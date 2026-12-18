import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  Link2,
  Loader2,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  PRIVACY_CLIENT_SCOPE_LABELS,
  PRIVACY_COMPANY_SCOPE_LABELS,
  PRIVACY_PROVIDERS_CATALOG,
  type PrivacyProviderConfig,
} from '../../data/privacyCatalogData';
import {
  MAX_PRIVACY_PDF_BYTES,
  createPrivacyDocument,
  deletePrivacyDocument,
  downloadPrivacyPdf,
  getPrivacyTimestampMillis,
  resolvePrivacyPdfBlobUrl,
  subscribePrivacyDocuments,
  validatePrivacyPdfFile,
  type ValidatedPrivacyPdfFile,
} from '../../services/privacyDocumentService';
import type {
  PrivacyClientScope,
  PrivacyCompanyScope,
  PrivacyDocumentDoc,
  PrivacyFinanziariaProviderId,
  PrivacySourceType,
  UserProfileDoc,
} from '../../types';
import { FinanziariaLogo } from '../BrandLogos';
import { PdfDocumentViewerModal } from '../PdfDocumentViewerModal';

interface PrivacyFinanziarieWorkspaceProps {
  userProfile: UserProfileDoc;
  canManagePrivacy: boolean;
}

type ProviderSelection = 'ALL' | PrivacyFinanziariaProviderId;

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatUploadDate(value: unknown): string {
  const ms = getPrivacyTimestampMillis(value);
  if (!ms) return '';
  try {
    return new Intl.DateTimeFormat('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

function getCurrentMonthEdition(): string {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `Agg. ${mm}/${now.getFullYear()}`;
}

export const PrivacyFinanziarieWorkspace: React.FC<PrivacyFinanziarieWorkspaceProps> = ({
  userProfile,
  canManagePrivacy,
}) => {
  const [selectedProvider, setSelectedProvider] = useState<ProviderSelection>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [cloudDocs, setCloudDocs] = useState<PrivacyDocumentDoc[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [docsError, setDocsError] = useState<string | null>(null);

  // Upload / Replace modal state (Admin / F&I Manager)
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [replacingDoc, setReplacingDoc] = useState<PrivacyDocumentDoc | null>(null);
  const [replacePreviousOnSave, setReplacePreviousOnSave] = useState(true);
  const [uploadProvider, setUploadProvider] = useState<PrivacyFinanziariaProviderId>('deutsche_bank');
  const [uploadClientScope, setUploadClientScope] = useState<PrivacyClientScope>('TUTTI');
  const [uploadCompanyScope, setUploadCompanyScope] = useState<PrivacyCompanyScope>('TUTTE');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadEdition, setUploadEdition] = useState(getCurrentMonthEdition());
  const [uploadNotes, setUploadNotes] = useState('');
  const [uploadSourceType, setUploadSourceType] = useState<PrivacySourceType>('PDF_UPLOAD');
  const [uploadExternalUrl, setUploadExternalUrl] = useState('');
  const [uploadFileMeta, setUploadFileMeta] = useState<ValidatedPrivacyPdfFile | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // Delete confirmation & PDF preview modal
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{
    doc: PrivacyDocumentDoc;
    blobUrl: string;
  } | null>(null);

  useEffect(() => {
    setLoadingDocs(true);
    setDocsError(null);
    const unsub = subscribePrivacyDocuments(
      (items) => {
        setCloudDocs(items);
        setLoadingDocs(false);
      },
      (err) => {
        setDocsError(err.message || 'Errore nel caricamento dell’archivio Privacy Finanziarie.');
        setLoadingDocs(false);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    return () => {
      if (previewDoc?.blobUrl) {
        URL.revokeObjectURL(previewDoc.blobUrl);
      }
    };
  }, [previewDoc]);

  const docsByProvider = useMemo(() => {
    const map: Record<PrivacyFinanziariaProviderId, PrivacyDocumentDoc[]> = {
      stellantis_fs: [],
      deutsche_bank: [],
      avvera: [],
      findomestic: [],
      santander: [],
      ca_autobank: [],
      agos: [],
      compass: [],
    };
    for (const d of cloudDocs) {
      if (d.provider in map) {
        map[d.provider].push(d);
      }
    }
    return map;
  }, [cloudDocs]);

  const coveredProvidersCount = useMemo(
    () =>
      PRIVACY_PROVIDERS_CATALOG.filter((p) => docsByProvider[p.id].length > 0).length,
    [docsByProvider]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesProviderOrDocs = (prov: PrivacyProviderConfig): boolean => {
    if (!normalizedQuery) return true;
    const provHaystack = `${prov.name} ${prov.shortName} ${prov.subtitle} ${prov.description}`.toLowerCase();
    if (provHaystack.includes(normalizedQuery)) return true;
    return docsByProvider[prov.id].some((d) =>
      `${d.title} ${d.editionLabel} ${d.notes} ${d.fileName}`.toLowerCase().includes(normalizedQuery)
    );
  };

  const filteredProviders = useMemo(
    () => PRIVACY_PROVIDERS_CATALOG.filter(matchesProviderOrDocs),
    [normalizedQuery, docsByProvider]
  );

  const activeProviderConfig: PrivacyProviderConfig | null = useMemo(
    () =>
      selectedProvider === 'ALL'
        ? null
        : PRIVACY_PROVIDERS_CATALOG.find((p) => p.id === selectedProvider) ?? null,
    [selectedProvider]
  );

  const handleOpenUploadModal = (
    targetProvider?: PrivacyFinanziariaProviderId,
    docToReplace?: PrivacyDocumentDoc | null
  ) => {
    const resolvedProvider: PrivacyFinanziariaProviderId =
      docToReplace?.provider ??
      targetProvider ??
      (selectedProvider === 'ALL' ? 'deutsche_bank' : selectedProvider);

    const providerMeta = PRIVACY_PROVIDERS_CATALOG.find((p) => p.id === resolvedProvider);

    setReplacingDoc(docToReplace ?? null);
    setReplacePreviousOnSave(Boolean(docToReplace));
    setUploadProvider(resolvedProvider);
    setUploadClientScope(docToReplace?.clientScope ?? 'TUTTI');
    setUploadCompanyScope(docToReplace?.companyScope ?? 'TUTTE');
    setUploadTitle(
      docToReplace?.title ??
        (providerMeta ? `Modulo Privacy ${providerMeta.shortName}` : '')
    );
    setUploadEdition(getCurrentMonthEdition());
    setUploadNotes(docToReplace?.notes ?? '');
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
      const validated = validatePrivacyPdfFile(file);
      setUploadFileMeta(validated);
      if (!uploadTitle.trim()) {
        const cleanName = validated.fileName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
        setUploadTitle(cleanName.slice(0, 160));
      }
    } catch (err) {
      setUploadFileMeta(null);
      setUploadError(err instanceof Error ? err.message : 'File PDF non valido.');
    }
  };

  const handleSubmitUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePrivacy || uploading) return;

    setUploadError(null);
    setUploading(true);
    try {
      await createPrivacyDocument(
        {
          provider: uploadProvider,
          clientScope: uploadClientScope,
          companyScope: uploadCompanyScope,
          title: uploadTitle,
          editionLabel: uploadEdition,
          notes: uploadNotes,
          sourceType: uploadSourceType,
          externalUrl: uploadExternalUrl,
          file: uploadFileMeta?.file ?? null,
          fileName: uploadFileMeta?.fileName,
        },
        userProfile
      );

      if (replacingDoc && replacePreviousOnSave) {
        await deletePrivacyDocument(replacingDoc);
      }

      const providerMeta = PRIVACY_PROVIDERS_CATALOG.find((p) => p.id === uploadProvider);
      setUploadModalOpen(false);
      setReplacingDoc(null);
      setFeedbackBanner(
        replacingDoc && replacePreviousOnSave
          ? `Privacy aggiornata per ${providerMeta?.shortName || uploadProvider}: la versione precedente è stata sostituita ed è subito attiva per tutti i venditori.`
          : `Privacy pubblicata in ${providerMeta?.shortName || uploadProvider} e subito disponibile per tutti i venditori.`
      );
      window.setTimeout(() => setFeedbackBanner(null), 6000);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Errore durante il salvataggio del modulo Privacy.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDoc = async (docItem: PrivacyDocumentDoc) => {
    if (!canManagePrivacy || deletingId) return;
    setDeletingId(docItem.id);
    try {
      await deletePrivacyDocument(docItem);
      setConfirmDeleteId(null);
      setFeedbackBanner('Modulo Privacy rimosso dall’archivio.');
      window.setTimeout(() => setFeedbackBanner(null), 4000);
    } catch (err) {
      setDocsError(err instanceof Error ? err.message : 'Impossibile eliminare il documento.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleOpenPdfPreview = async (docItem: PrivacyDocumentDoc) => {
    setLoadingPreviewId(docItem.id);
    setDocsError(null);
    try {
      const blobUrl = await resolvePrivacyPdfBlobUrl(docItem);
      setPreviewDoc((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return { doc: docItem, blobUrl };
      });
    } catch (err) {
      setDocsError(err instanceof Error ? err.message : 'Impossibile aprire l’anteprima PDF.');
    } finally {
      setLoadingPreviewId(null);
    }
  };

  const handleClosePdfPreview = () => {
    setPreviewDoc((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });
  };

  const handleDownloadPdf = async (docItem: PrivacyDocumentDoc) => {
    setDownloadingId(docItem.id);
    setDocsError(null);
    try {
      await downloadPrivacyPdf(docItem);
    } catch (err) {
      setDocsError(err instanceof Error ? err.message : 'Impossibile scaricare il file PDF.');
    } finally {
      setDownloadingId(null);
    }
  };

  const renderDocRow = (docItem: PrivacyDocumentDoc, compact = false) => {
    const isPdf = docItem.sourceType === 'PDF_UPLOAD';
    const isConfirmingDelete = confirmDeleteId === docItem.id;
    const dateLabel = formatUploadDate(docItem.createdAt);

    return (
      <div
        key={docItem.id}
        className={`${compact ? 'px-4 py-3.5' : 'px-5 py-4'} flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors`}
      >
        <div className="min-w-0 space-y-1">
          <div className="text-[11px] font-medium text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-semibold text-emerald-700">
              {isPdf ? 'PDF aggiornato' : 'Link aggiornato'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{PRIVACY_CLIENT_SCOPE_LABELS[docItem.clientScope]}</span>
            {docItem.companyScope !== 'TUTTE' && (
              <>
                <span aria-hidden="true">·</span>
                <span>{PRIVACY_COMPANY_SCOPE_LABELS[docItem.companyScope]}</span>
              </>
            )}
            {docItem.editionLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[#0B1F42] font-semibold">
                  {docItem.editionLabel}
                </span>
              </>
            )}
            {dateLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{dateLabel}</span>
              </>
            )}
            {isPdf && docItem.sizeBytes > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{formatBytes(docItem.sizeBytes)}</span>
              </>
            )}
          </div>
          <div className="font-display font-bold text-sm text-[#0B1F42] leading-snug">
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
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B1F42] hover:bg-[#132E5E] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                {loadingPreviewId === docItem.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Printer className="w-3.5 h-3.5" />
                )}
                <span>{loadingPreviewId === docItem.id ? 'Apertura...' : 'Apri & Stampa'}</span>
              </button>
              <button
                type="button"
                disabled={downloadingId === docItem.id}
                onClick={() => void handleDownloadPdf(docItem)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] disabled:opacity-60 text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap"
              >
                {downloadingId === docItem.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>Scarica</span>
              </button>
            </>
          ) : (
            <a
              href={docItem.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold transition-colors whitespace-nowrap"
            >
              <span>Apri Modulo</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}

          {canManagePrivacy && (
            <>
              <button
                type="button"
                onClick={() => handleOpenUploadModal(docItem.provider, docItem)}
                title="Carica nuova versione PDF sostituendo questa"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:border-[#B00014] hover:text-[#B00014] text-xs font-bold text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Aggiorna PDF</span>
              </button>

              {isConfirmingDelete ? (
                <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2 py-1">
                  <button
                    type="button"
                    disabled={deletingId === docItem.id}
                    onClick={() => void handleDeleteDoc(docItem)}
                    className="px-2 py-1 rounded bg-[#B00014] hover:bg-red-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                  >
                    {deletingId === docItem.id ? '...' : 'Elimina'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Annulla
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(docItem.id)}
                  title="Elimina modulo Privacy"
                  className="p-2 rounded-lg border border-slate-200 text-slate-400 hover:text-[#B00014] hover:border-red-200 hover:bg-red-50/50 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-[1440px] mx-auto space-y-6">
      {/* Top Workspace Header */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(11,31,66,0.05)] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
              <span className="font-semibold text-[#0B1F42]">Modulistica Ufficiale Clienti</span>
              <span aria-hidden="true">·</span>
              <span>{PRIVACY_PROVIDERS_CATALOG.length} Finanziarie</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-emerald-700">
                {coveredProvidersCount}/{PRIVACY_PROVIDERS_CATALOG.length} con PDF attivo
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{cloudDocs.length} moduli pubblicati</span>
            </div>
            <h1 className="font-display text-2xl sm:text-[28px] font-extrabold text-[#0B1F42] tracking-tight">
              Privacy Finanziarie
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
              Archivio centralizzato delle informative Privacy aggiornate da far firmare al cliente
              prima dell’invio della pratica in valutazione. Ogni caricamento o sostituzione rende
              immediatamente attiva l’ultima versione per tutti i venditori della Suite.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cerca finanziaria o modulo..."
                className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Cancella ricerca"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {canManagePrivacy && (
              <button
                type="button"
                onClick={() => handleOpenUploadModal()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shadow-xs"
              >
                <Upload className="w-4 h-4" />
                <span>Carica PDF Privacy</span>
              </button>
            )}
          </div>
        </div>

        {feedbackBanner && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{feedbackBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
              aria-label="Chiudi avviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {docsError && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-semibold text-red-900 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0" />
              <span>{docsError}</span>
            </div>
            <button
              type="button"
              onClick={() => setDocsError(null)}
              className="text-red-700 hover:text-red-950 cursor-pointer"
              aria-label="Chiudi errore"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </section>

      {/* Mobile Horizontal Selector */}
      <div className="flex lg:hidden items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedProvider('ALL')}
          className={`shrink-0 px-3.5 py-2 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
            selectedProvider === 'ALL'
              ? 'bg-[#0B1F42] border-[#0B1F42] text-white'
              : 'bg-white border-slate-200 text-[#0B1F42]'
          }`}
        >
          Tutte ({PRIVACY_PROVIDERS_CATALOG.length})
        </button>
        {PRIVACY_PROVIDERS_CATALOG.map((prov) => {
          const isSelected = selectedProvider === prov.id;
          const count = docsByProvider[prov.id].length;
          return (
            <button
              key={prov.id}
              type="button"
              onClick={() => setSelectedProvider(prov.id)}
              className={`shrink-0 flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                isSelected
                  ? 'bg-[#0B1F42] border-[#0B1F42] text-white'
                  : 'bg-white border-slate-200 text-[#0B1F42]'
              }`}
            >
              <FinanziariaLogo provider={prov.logoKey} size="xs" />
              <span>{prov.shortName}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  isSelected ? 'text-slate-300' : count > 0 ? 'text-emerald-700' : 'text-slate-400'
                }`}
              >
                ({count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[288px_1fr] gap-6 items-start">
        {/* Left Finanziarie Rail (Desktop) */}
        <aside className="hidden lg:block bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-[0_1px_3px_rgba(11,31,66,0.05)] sticky top-20 space-y-2">
          <div className="px-2 pt-1 pb-2 border-b border-slate-100 flex items-center justify-between">
            <span className="text-xs font-bold text-[#0B1F42]">Finanziarie</span>
            <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
              {coveredProvidersCount}/{PRIVACY_PROVIDERS_CATALOG.length} pronte
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSelectedProvider('ALL')}
            className={`w-full text-left px-3 py-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
              selectedProvider === 'ALL'
                ? 'bg-[#F1F5F9] border-[#0B1F42] ring-1 ring-[#0B1F42]/20'
                : 'bg-white border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/70'
            }`}
          >
            <div>
              <div className="font-display font-extrabold text-xs text-[#0B1F42]">
                Tutte le Finanziarie
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                Panoramica completa e stampa rapida
              </div>
            </div>
            <span className="font-mono text-[11px] font-bold text-[#0B1F42] tabular-nums">
              {PRIVACY_PROVIDERS_CATALOG.length}
            </span>
          </button>

          <div className="space-y-1.5 pt-1">
            {PRIVACY_PROVIDERS_CATALOG.map((prov) => {
              const isSelected = selectedProvider === prov.id;
              const docs = docsByProvider[prov.id];
              const latest = docs[0];

              return (
                <button
                  key={prov.id}
                  type="button"
                  onClick={() => setSelectedProvider(prov.id)}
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
                        docs.length > 0 ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {docs.length > 0 ? `${docs.length} PDF` : 'Vuoto'}
                    </span>
                  </div>
                  <div>
                    <div className="font-display font-extrabold text-xs text-[#0B1F42] leading-snug">
                      {prov.shortName}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate tabular-nums">
                      {latest
                        ? latest.editionLabel || formatUploadDate(latest.createdAt) || 'PDF caricato'
                        : 'In attesa di caricamento PDF'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Primary Viewport */}
        <div className="min-w-0 space-y-5">
          {loadingDocs ? (
            <section className="bg-white border border-slate-200/90 rounded-2xl p-8 text-center space-y-2">
              <Loader2 className="w-6 h-6 text-[#0B1F42] animate-spin mx-auto" />
              <p className="text-xs font-semibold text-slate-600">
                Caricamento archivio Privacy Finanziarie...
              </p>
            </section>
          ) : selectedProvider === 'ALL' ? (
            /* ALL PROVIDERS OVERVIEW GRID */
            filteredProviders.length === 0 ? (
              <section className="bg-white border border-slate-200/90 rounded-2xl p-8 text-center space-y-2">
                <p className="text-sm font-bold text-[#0B1F42]">
                  Nessuna finanziaria o modulo trovato per &ldquo;{searchQuery}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs font-bold text-[#B00014] hover:underline cursor-pointer"
                >
                  Mostra tutte le finanziarie
                </button>
              </section>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                {filteredProviders.map((prov) => {
                  const docs = docsByProvider[prov.id];
                  const latestDoc = docs[0] ?? null;

                  return (
                    <article
                      key={prov.id}
                      className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(11,31,66,0.05)] flex flex-col justify-between"
                    >
                      <div>
                        <div className="h-1 w-full" style={{ backgroundColor: prov.accentHex }} />
                        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <FinanziariaLogo provider={prov.logoKey} size="sm" />
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => setSelectedProvider(prov.id)}
                                className="font-display font-extrabold text-base text-[#0B1F42] hover:text-[#B00014] transition-colors text-left cursor-pointer truncate block"
                              >
                                {prov.name}
                              </button>
                              <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                                {docs.length > 0 ? (
                                  <span className="font-semibold text-emerald-700">
                                    {docs.length === 1
                                      ? '1 modulo attivo'
                                      : `${docs.length} moduli attivi`}
                                  </span>
                                ) : (
                                  <span className="text-amber-700 font-semibold">
                                    PDF da caricare
                                  </span>
                                )}
                                <span aria-hidden="true">·</span>
                                <span>
                                  {prov.mandatoryForIstruttoria
                                    ? 'Obbligatoria in istruttoria'
                                    : 'Integrativa / facoltativa'}
                                </span>
                              </div>
                            </div>
                          </div>

                          {canManagePrivacy && (
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenUploadModal(prov.id, docs.length === 1 ? latestDoc : null)
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#B00014] hover:text-[#B00014] text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {latestDoc ? (
                                <>
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  <span>{docs.length === 1 ? 'Aggiorna PDF' : 'Aggiungi PDF'}</span>
                                </>
                              ) : (
                                <>
                                  <Upload className="w-3.5 h-3.5 text-[#B00014]" />
                                  <span>Carica PDF</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        {docs.length === 0 ? (
                          <div className="px-4 sm:px-5 py-5 text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <span className="leading-relaxed">
                              Nessun modulo Privacy caricato per <strong>{prov.shortName}</strong>.
                            </span>
                            {canManagePrivacy && (
                              <button
                                type="button"
                                onClick={() => handleOpenUploadModal(prov.id, null)}
                                className="text-xs font-bold text-[#B00014] hover:underline whitespace-nowrap cursor-pointer text-left"
                              >
                                + Carica PDF aggiornato
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-100">
                            {docs.map((docItem) => renderDocRow(docItem, true))}
                          </div>
                        )}
                      </div>

                      {docs.length > 0 && canManagePrivacy && (
                        <div className="px-4 sm:px-5 py-2.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                          <button
                            type="button"
                            onClick={() => setSelectedProvider(prov.id)}
                            className="font-semibold text-[#0B1F42] hover:underline cursor-pointer"
                          >
                            Apri scheda completa {prov.shortName}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenUploadModal(prov.id, null)}
                            className="font-bold text-[#B00014] hover:underline cursor-pointer"
                          >
                            + Aggiungi altro modulo (es. Aziende)
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )
          ) : activeProviderConfig ? (
            /* SINGLE SELECTED FINANZIARIA DETAIL VIEW */
            <>
              <section className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(11,31,66,0.05)]">
                <div
                  className="h-1.5 w-full"
                  style={{ backgroundColor: activeProviderConfig.accentHex }}
                />
                <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-2.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-3">
                      <FinanziariaLogo provider={activeProviderConfig.logoKey} size="md" />
                      <div>
                        <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight">
                          {activeProviderConfig.name}
                        </h2>
                        <p className="text-xs font-semibold text-slate-600 mt-0.5">
                          {activeProviderConfig.subtitle}
                        </p>
                      </div>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-3xl">
                      {activeProviderConfig.description}
                    </p>
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#0B1F42] shrink-0" />
                      <span>{activeProviderConfig.requirementNote}</span>
                    </p>
                  </div>

                  {canManagePrivacy && (
                    <button
                      type="button"
                      onClick={() => handleOpenUploadModal(activeProviderConfig.id, null)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Carica PDF Privacy</span>
                    </button>
                  )}
                </div>
              </section>

              <section className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(11,31,66,0.05)]">
                <div className="px-5 py-4 bg-slate-50/90 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <FileCheck2 className="w-4 h-4 text-[#B00014] shrink-0" />
                    <div>
                      <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                        Moduli Privacy Aggiornati · {activeProviderConfig.shortName}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Stampa il modulo PDF per farlo firmare al cliente e poi caricalo nella
                        sezione Privacy della pratica in Gestione Finanziamenti.
                      </p>
                    </div>
                  </div>
                </div>

                {docsByProvider[activeProviderConfig.id].length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                    <div className="space-y-1">
                      <h4 className="font-display text-sm font-extrabold text-[#0B1F42]">
                        Nessun PDF Privacy caricato per {activeProviderConfig.shortName}
                      </h4>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        {canManagePrivacy
                          ? 'Carica qui il PDF aggiornato della finanziaria: sarà immediatamente visibile e stampabile da tutti i venditori.'
                          : 'Il modulo PDF aggiornato verrà pubblicato qui dall’amministrazione / F&I Manager.'}
                      </p>
                    </div>
                    {canManagePrivacy && (
                      <button
                        type="button"
                        onClick={() => handleOpenUploadModal(activeProviderConfig.id, null)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Carica primo PDF per {activeProviderConfig.shortName}</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {docsByProvider[activeProviderConfig.id].map((docItem) =>
                      renderDocRow(docItem, false)
                    )}
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>
      </div>

      {/* Upload / Replace Privacy Modal (Admin / F&I Manager only) */}
      {uploadModalOpen && canManagePrivacy && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden my-auto">
            <div className="px-6 py-4 bg-[#0B1F42] text-white flex items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-extrabold">
                  {replacingDoc
                    ? 'Aggiorna Modulo Privacy (Nuova Versione)'
                    : 'Carica Modulo Privacy Finanziaria'}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Il PDF pubblicato sarà subito disponibile e stampabile da tutti i venditori.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUploadModalOpen(false);
                  setReplacingDoc(null);
                }}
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

              {replacingDoc && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="text-xs font-bold text-[#0B1F42]">
                    Aggiornamento di: {replacingDoc.title}
                  </div>
                  <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={replacePreviousOnSave}
                      onChange={(e) => setReplacePreviousOnSave(e.target.checked)}
                      className="mt-0.5 accent-[#B00014]"
                    />
                    <span>
                      <strong>Sostituisci automaticamente la versione precedente</strong> così i
                      venditori vedono solo questo nuovo PDF aggiornato.
                    </span>
                  </label>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                    Finanziaria *
                  </label>
                  <select
                    value={uploadProvider}
                    onChange={(e) => {
                      const nextProv = e.target.value as PrivacyFinanziariaProviderId;
                      setUploadProvider(nextProv);
                      if (!replacingDoc) {
                        const meta = PRIVACY_PROVIDERS_CATALOG.find((p) => p.id === nextProv);
                        if (meta) setUploadTitle(`Modulo Privacy ${meta.shortName}`);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none bg-white"
                  >
                    {PRIVACY_PROVIDERS_CATALOG.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                    Tipologia Cliente
                  </label>
                  <select
                    value={uploadClientScope}
                    onChange={(e) => setUploadClientScope(e.target.value as PrivacyClientScope)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none bg-white"
                  >
                    {(Object.keys(PRIVACY_CLIENT_SCOPE_LABELS) as PrivacyClientScope[]).map(
                      (scope) => (
                        <option key={scope} value={scope}>
                          {PRIVACY_CLIENT_SCOPE_LABELS[scope]}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                    Azienda / Concessionaria
                  </label>
                  <select
                    value={uploadCompanyScope}
                    onChange={(e) => setUploadCompanyScope(e.target.value as PrivacyCompanyScope)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none bg-white"
                  >
                    {(Object.keys(PRIVACY_COMPANY_SCOPE_LABELS) as PrivacyCompanyScope[]).map(
                      (scope) => (
                        <option key={scope} value={scope}>
                          {PRIVACY_COMPANY_SCOPE_LABELS[scope]}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                    Versione / Aggiornamento
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={uploadEdition}
                    onChange={(e) => setUploadEdition(e.target.value)}
                    placeholder="es. Agg. 12/2026"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                  Titolo Modulo Privacy *
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="es. Modulo Privacy Deutsche Bank · Privati & Aziende"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                />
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
                    <span>Carica PDF (max {Math.round(MAX_PRIVACY_PDF_BYTES / (1024 * 1024))} MB)</span>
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
                      Seleziona il PDF aggiornato della finanziaria (max{' '}
                      {Math.round(MAX_PRIVACY_PDF_BYTES / (1024 * 1024))} MB).
                    </p>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                    Indirizzo URL del modulo Privacy (https://...) *
                  </label>
                  <input
                    type="url"
                    required
                    maxLength={600}
                    value={uploadExternalUrl}
                    onChange={(e) => setUploadExternalUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                  Note per i venditori (facoltativo)
                </label>
                <textarea
                  rows={2}
                  maxLength={600}
                  value={uploadNotes}
                  onChange={(e) => setUploadNotes(e.target.value)}
                  placeholder="es. Far firmare sia pagina 1 sia pagina 2 (consenso CRIF + trattamento dati)."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setUploadModalOpen(false);
                    setReplacingDoc(null);
                  }}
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
                  <span>
                    {uploading
                      ? 'Salvataggio...'
                      : replacingDoc && replacePreviousOnSave
                        ? 'Pubblica e Sostituisci'
                        : 'Pubblica Privacy'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inline PDF Viewer & Print Modal (pdfjs-dist canvas renderer) */}
      {previewDoc && (
        <PdfDocumentViewerModal
          title={previewDoc.doc.title}
          subtitle={`${previewDoc.doc.fileName}${previewDoc.doc.editionLabel ? ` · ${previewDoc.doc.editionLabel}` : ''}`}
          fileName={previewDoc.doc.fileName || `${previewDoc.doc.id}.pdf`}
          blobUrl={previewDoc.blobUrl}
          onClose={handleClosePdfPreview}
        />
      )}
    </div>
  );
};
