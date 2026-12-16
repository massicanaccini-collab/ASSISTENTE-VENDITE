import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FileImage,
  FileText,
  FolderOpen,
  IdCard,
  Loader2,
  ReceiptText,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  FINANCING_DOCUMENT_CATEGORIES,
  isStellantisFinanziaria,
} from '../../services/financingApplicationService';
import {
  downloadGcsOrLegacyFile,
  resolveDocumentBlobUrl,
} from '../../services/gcsClientService';
import type {
  FinancingApplicationDocumentDoc,
  FinancingDocumentCategory,
} from '../../types';
import { FINANCING_SCAN_ACCEPT } from '../../utils/scanFileConverter';

interface FinancingDocumentUploadPanelProps {
  documents: FinancingApplicationDocumentDoc[];
  loadingDocs?: boolean;
  readOnly?: boolean;
  lockedReason?: string;
  societaFinanziaria?: string;
  societaFinanziariaAltro?: string;
  requirePrivacy?: boolean;
  onUploadFile?: (category: FinancingDocumentCategory, file: File) => Promise<void>;
  onDeleteDocument?: (docItem: FinancingApplicationDocumentDoc) => Promise<void>;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function CategoryIcon({
  category,
  className,
}: {
  category: FinancingDocumentCategory;
  className?: string;
}) {
  if (category === 'DOCUMENTI_ANAGRAFICI') return <IdCard className={className} />;
  if (category === 'DOCUMENTI_DI_REDDITO') return <ReceiptText className={className} />;
  if (category === 'SECCI') return <FileCheck2 className={className} />;
  if (category === 'PRIVACY') return <ShieldCheck className={className} />;
  return <FolderOpen className={className} />;
}

export const FinancingDocumentUploadPanel: React.FC<FinancingDocumentUploadPanelProps> = ({
  documents,
  loadingDocs = false,
  readOnly = false,
  lockedReason,
  societaFinanziaria,
  societaFinanziariaAltro,
  requirePrivacy,
  onUploadFile,
  onDeleteDocument,
}) => {
  const [uploadingCategory, setUploadingCategory] = useState<FinancingDocumentCategory | null>(
    null
  );
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<FinancingApplicationDocumentDoc | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const isStellantis = isStellantisFinanziaria(societaFinanziaria, societaFinanziariaAltro);
  const isPrivacyMandatory = !isStellantis && (requirePrivacy ?? true);

  const fileInputRefs = useRef<Record<FinancingDocumentCategory, HTMLInputElement | null>>({
    DOCUMENTI_ANAGRAFICI: null,
    DOCUMENTI_DI_REDDITO: null,
    SECCI: null,
    PRIVACY: null,
    ALTRI_DOCUMENTI: null,
  });

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    if (!previewDoc) {
      setPreviewUrl(null);
      setPreviewError(null);
      setLoadingPreview(false);
      return;
    }

    setLoadingPreview(true);
    setPreviewError(null);
    setPreviewUrl(null);

    resolveDocumentBlobUrl({
      gcsPath: previewDoc.gcsPath,
      dataUrl: previewDoc.dataUrl,
      fileName: previewDoc.fileName,
      mimeType: previewDoc.mimeType,
    })
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setPreviewUrl(url);
      })
      .catch((err) => {
        if (!active) return;
        setPreviewError(
          err instanceof Error ? err.message : 'Impossibile caricare l’anteprima del documento.'
        );
      })
      .finally(() => {
        if (active) setLoadingPreview(false);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [previewDoc]);

  const handleFilesSelected = async (
    category: FinancingDocumentCategory,
    files: FileList | null
  ) => {
    if (!files || files.length === 0 || !onUploadFile) return;
    setErrorMessage(null);
    setUploadingCategory(category);
    try {
      for (const file of Array.from(files)) {
        await onUploadFile(category, file);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore durante il caricamento del documento.'
      );
    } finally {
      setUploadingCategory(null);
      const input = fileInputRefs.current[category];
      if (input) input.value = '';
    }
  };

  const handleDelete = async (docItem: FinancingApplicationDocumentDoc) => {
    if (!onDeleteDocument) return;
    setErrorMessage(null);
    setDeletingDocId(docItem.id);
    try {
      await onDeleteDocument(docItem);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Impossibile eliminare il documento.'
      );
    } finally {
      setDeletingDocId(null);
    }
  };

  const handleDownloadDocument = async (docItem: FinancingApplicationDocumentDoc) => {
    setErrorMessage(null);
    setDownloadingDocId(docItem.id);
    try {
      await downloadGcsOrLegacyFile({
        gcsPath: docItem.gcsPath,
        dataUrl: docItem.dataUrl,
        fileName: docItem.fileName,
        mimeType: docItem.mimeType,
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Impossibile scaricare il documento.'
      );
    } finally {
      setDownloadingDocId(null);
    }
  };

  return (
    <div className="space-y-4">
      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
          <div className="flex-1">{errorMessage}</div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-red-500 hover:text-red-800 cursor-pointer"
            aria-label="Chiudi errore"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {lockedReason && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{lockedReason}</span>
        </div>
      )}

      {loadingDocs ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#0B1F42]" />
          <span>Caricamento documenti pratica in corso...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {FINANCING_DOCUMENT_CATEGORIES.map((cat) => {
            const catDocs = documents.filter((d) => d.category === cat.key);
            const isUploadingThis = uploadingCategory === cat.key;
            const disabledUpload = readOnly || Boolean(lockedReason) || Boolean(uploadingCategory);
            const isMandatorySecci = cat.key === 'SECCI';
            const isMandatoryPrivacy = cat.key === 'PRIVACY' && isPrivacyMandatory;
            const isMissingMandatory =
              !readOnly && (isMandatorySecci || isMandatoryPrivacy) && catDocs.length === 0;

            return (
              <div
                key={cat.key}
                className={`rounded-2xl p-4 flex flex-col justify-between gap-4 border ${
                  isMissingMandatory
                    ? 'bg-red-50/45 border-[#B00014]/45'
                    : 'bg-slate-50/75 border-slate-200/90'
                }`}
              >
                <div className="space-y-3">
                  {/* Category Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 ${
                          isMissingMandatory ? 'bg-[#B00014]' : 'bg-[#0B1F42]'
                        }`}
                      >
                        <CategoryIcon category={cat.key} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                            {cat.label}
                          </h3>
                          {cat.key === 'SECCI' && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wider ${
                                catDocs.length > 0
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-[#B00014] text-white'
                              }`}
                            >
                              Obbligatorio
                            </span>
                          )}
                          {cat.key === 'PRIVACY' &&
                            (isStellantis ? (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-slate-200 text-slate-600">
                                Facoltativo · Stellantis
                              </span>
                            ) : (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wider ${
                                  catDocs.length > 0
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-[#B00014] text-white'
                                }`}
                              >
                                {societaFinanziaria ? 'Obbligatorio' : 'Obblig. (no Stellantis)'}
                              </span>
                            ))}
                        </div>
                        <p className="text-[11px] text-slate-500 leading-snug mt-0.5">{cat.hint}</p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-md text-[11px] font-mono font-bold tabular-nums ${
                        catDocs.length > 0
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {catDocs.length}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-500 leading-relaxed bg-white border border-slate-200/70 rounded-lg px-2.5 py-2">
                    <strong className="text-slate-700">Esempi:</strong> {cat.examples}
                  </p>

                  {/* Uploaded Files List */}
                  {catDocs.length === 0 ? (
                    <div className="py-4 px-3 rounded-xl border border-dashed border-slate-300 bg-white/70 text-center text-[11px] text-slate-500">
                      Nessun documento caricato in questa sezione
                    </div>
                  ) : (
                    <ul className="space-y-2">
                      {catDocs.map((docItem) => {
                        const isPdf = docItem.mimeType === 'application/pdf';
                        const isDeleting = deletingDocId === docItem.id;
                        return (
                          <li
                            key={docItem.id}
                            className="bg-white border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div
                                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                  isPdf
                                    ? 'bg-red-50 text-[#B00014]'
                                    : 'bg-sky-50 text-[#0B1F42]'
                                }`}
                              >
                                {isPdf ? (
                                  <FileText className="w-3.5 h-3.5" />
                                ) : (
                                  <FileImage className="w-3.5 h-3.5" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div
                                  className="text-xs font-bold text-[#0B1F42] truncate"
                                  title={docItem.fileName}
                                >
                                  {docItem.fileName}
                                </div>
                                <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                                  {isPdf ? 'PDF' : 'IMG'} · {formatFileSize(docItem.sizeBytes)}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setPreviewDoc(docItem)}
                                title="Anteprima documento"
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-[#0B1F42] text-slate-700 hover:text-white transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={downloadingDocId === docItem.id}
                                onClick={() => void handleDownloadDocument(docItem)}
                                title="Scarica file"
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-emerald-700 text-slate-700 hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
                              >
                                {downloadingDocId === docItem.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Download className="w-3.5 h-3.5" />
                                )}
                              </button>
                              {!readOnly && onDeleteDocument && (
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => handleDelete(docItem)}
                                  title="Rimuovi documento"
                                  className="p-1.5 rounded-lg bg-red-50 hover:bg-[#B00014] text-[#B00014] hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
                                >
                                  {isDeleting ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* Upload CTA per Category */}
                {!readOnly && (
                  <div>
                    <input
                      ref={(el) => {
                        fileInputRefs.current[cat.key] = el;
                      }}
                      type="file"
                      accept={FINANCING_SCAN_ACCEPT}
                      multiple
                      disabled={disabledUpload}
                      onChange={(e) => handleFilesSelected(cat.key, e.target.files)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={disabledUpload}
                      onClick={() => fileInputRefs.current[cat.key]?.click()}
                      className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border-2 border-dashed border-[#0B1F42]/35 hover:border-[#B00014] hover:bg-red-50/30 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer"
                    >
                      {isUploadingThis ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-[#B00014]" />
                          <span>Caricamento...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4 text-[#B00014]" />
                          <span>Carica {cat.shortLabel} (PDF / Scansioni / Foto)</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!readOnly && !lockedReason && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
          <div className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>
              Scansioni (PDF, TIFF, BMP, PNG, WEBP, JPG) archiviate in modo permanente su Google Cloud
              Storage (fino a 4 MB per file).
            </span>
          </div>
          <span className="font-mono font-bold text-[#0B1F42] tabular-nums">
            Totale allegati: {documents.length}
          </span>
        </div>
      )}

      {/* Document Preview Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#0B1F42] text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-display font-bold text-sm truncate">
                  {previewDoc.fileName}
                </div>
                <div className="text-[11px] text-slate-300">
                  Caricato da {previewDoc.uploadedByName} · {formatFileSize(previewDoc.sizeBytes)}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadDocument(previewDoc)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold text-white cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Scarica</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                  aria-label="Chiudi anteprima"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-100 p-4 flex items-center justify-center min-h-[380px]">
              {loadingPreview ? (
                <div className="flex flex-col items-center gap-2 text-xs text-slate-600">
                  <Loader2 className="w-6 h-6 animate-spin text-[#0B1F42]" />
                  <span>Recupero sicuro del documento dal cloud...</span>
                </div>
              ) : previewError ? (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 max-w-md text-center space-y-1">
                  <AlertCircle className="w-5 h-5 text-[#B00014] mx-auto" />
                  <p className="font-bold">Impossibile visualizzare il documento</p>
                  <p>{previewError}</p>
                </div>
              ) : previewUrl ? (
                previewDoc.mimeType === 'application/pdf' ? (
                  <iframe
                    title={previewDoc.fileName}
                    src={previewUrl}
                    className="w-full h-[70vh] rounded-lg bg-white border border-slate-200"
                  />
                ) : (
                  <img
                    src={previewUrl}
                    alt={previewDoc.fileName}
                    className="max-w-full max-h-[72vh] object-contain rounded-lg shadow-sm bg-white"
                  />
                )
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
