import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  Loader2,
  Printer,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface PdfDocumentViewerModalProps {
  title: string;
  subtitle?: string;
  fileName: string;
  blobUrl: string;
  pdfBytes?: Uint8Array;
  onDownload?: () => void;
  onClose: () => void;
}

interface RenderedPdfPage {
  pageNumber: number;
  dataUrl: string;
  width: number;
  height: number;
}

export const PdfDocumentViewerModal: React.FC<PdfDocumentViewerModalProps> = ({
  title,
  subtitle,
  fileName,
  blobUrl,
  pdfBytes,
  onDownload,
  onClose,
}) => {
  const [pages, setPages] = useState<RenderedPdfPage[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const renderPdf = async () => {
      setLoading(true);
      setError(null);
      setPages([]);
      setTotalPages(0);

      try {
        const [pdfjs, workerModule] = await Promise.all([
          import('pdfjs-dist'),
          import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
        ]);

        if (!pdfjs.GlobalWorkerOptions.workerSrc) {
          pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
        }

        let pdfData: Uint8Array;
        if (pdfBytes && pdfBytes.byteLength > 0) {
          // Copy buffer so pdf.js worker transfer never detaches caller's Uint8Array
          pdfData = pdfBytes.slice();
        } else {
          const response = await fetch(blobUrl);
          if (!response.ok) {
            throw new Error('Impossibile leggere il contenuto del file PDF.');
          }
          const buffer = await response.arrayBuffer();
          pdfData = new Uint8Array(buffer);
        }

        const loadingTask = pdfjs.getDocument({
          data: pdfData,
        });

        try {
          const pdfDoc = await loadingTask.promise;
          if (cancelled) {
            return;
          }

          const count = pdfDoc.numPages;
          setTotalPages(count);

          const rendered: RenderedPdfPage[] = [];
          for (let pageNum = 1; pageNum <= count; pageNum += 1) {
            if (cancelled) break;
            const page = await pdfDoc.getPage(pageNum);
            const baseViewport = page.getViewport({ scale: 1 });
            // Render at crisp print/reading resolution (~1600px on longest side)
            const longest = Math.max(baseViewport.width, baseViewport.height, 1);
            const scale = Math.min(2.4, Math.max(1.5, 1600 / longest));
            const viewport = page.getViewport({ scale });

            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(viewport.width));
            canvas.height = Math.max(1, Math.round(viewport.height));
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              throw new Error('Canvas grafico non disponibile nel browser.');
            }
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            await page.render({
              canvas,
              viewport,
              background: '#FFFFFF',
            }).promise;

            const dataUrl = canvas.toDataURL('image/png');
            rendered.push({
              pageNumber: pageNum,
              dataUrl,
              width: Math.round(baseViewport.width),
              height: Math.round(baseViewport.height),
            });
            page.cleanup();

            if (!cancelled) {
              setPages([...rendered]);
            }
          }
        } finally {
          await loadingTask.destroy().catch(() => undefined);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Errore durante il caricamento dell’anteprima PDF.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void renderPdf();

    return () => {
      cancelled = true;
    };
  }, [blobUrl, pdfBytes]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handlePrint = () => {
    if (pages.length === 0 || printing) return;
    setPrinting(true);

    try {
      const printFrame = document.createElement('iframe');
      printFrame.style.position = 'fixed';
      printFrame.style.right = '0';
      printFrame.style.bottom = '0';
      printFrame.style.width = '0';
      printFrame.style.height = '0';
      printFrame.style.border = '0';
      document.body.appendChild(printFrame);

      const frameDoc = printFrame.contentWindow?.document;
      if (!frameDoc) {
        document.body.removeChild(printFrame);
        setPrinting(false);
        return;
      }

      const pagesHtml = pages
        .map(
          (p, idx) => `
          <div class="pdf-print-page${idx < pages.length - 1 ? ' page-break' : ''}">
            <img src="${p.dataUrl}" alt="Pagina ${p.pageNumber}" />
          </div>`
        )
        .join('');

      const firstPage = pages[0];
      const isLandscape = firstPage ? firstPage.width > firstPage.height : false;

      frameDoc.open();
      frameDoc.write(`<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <title>${title.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</title>
  <style>
    @page { size: A4 ${isLandscape ? 'landscape' : 'portrait'}; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { background: #ffffff; width: 100%; }
    .pdf-print-page {
      width: 100%;
      display: flex;
      justify-content: center;
      align-items: flex-start;
    }
    .pdf-print-page img {
      width: 100%;
      max-width: 100%;
      height: auto;
      display: block;
    }
    .page-break {
      page-break-after: always;
      break-after: page;
    }
  </style>
</head>
<body>${pagesHtml}</body>
</html>`);
      frameDoc.close();

      const triggerPrint = () => {
        try {
          printFrame.contentWindow?.focus();
          printFrame.contentWindow?.print();
        } finally {
          window.setTimeout(() => {
            if (printFrame.parentNode) {
              printFrame.parentNode.removeChild(printFrame);
            }
            setPrinting(false);
          }, 1200);
        }
      };

      const imgs = Array.from(frameDoc.querySelectorAll('img'));
      if (imgs.length === 0) {
        triggerPrint();
        return;
      }

      let loaded = 0;
      const onImgDone = () => {
        loaded += 1;
        if (loaded >= imgs.length) {
          window.setTimeout(triggerPrint, 120);
        }
      };
      imgs.forEach((img) => {
        if (img.complete) {
          onImgDone();
        } else {
          img.onload = onImgDone;
          img.onerror = onImgDone;
        }
      });
    } catch {
      setPrinting(false);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-2 sm:p-5">
      <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-5xl h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Viewer Bar */}
        <div className="px-4 sm:px-5 py-3 bg-[#0B1F42] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="font-display font-bold text-sm truncate">{title}</div>
            <div className="text-[11px] text-slate-300 truncate tabular-nums">
              {subtitle || fileName}
              {totalPages > 0 ? ` · ${totalPages} ${totalPages === 1 ? 'pagina' : 'pagine'}` : ''}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Zoom Controls */}
            <div className="inline-flex items-center bg-white/10 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setZoomPercent((z) => Math.max(60, z - 15))}
                disabled={zoomPercent <= 60}
                className="p-1.5 rounded text-slate-200 hover:text-white hover:bg-white/10 disabled:opacity-40 cursor-pointer"
                title="Riduci zoom"
                aria-label="Riduci zoom"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 font-mono text-[11px] font-bold tabular-nums text-white min-w-[46px] text-center">
                {zoomPercent}%
              </span>
              <button
                type="button"
                onClick={() => setZoomPercent((z) => Math.min(175, z + 15))}
                disabled={zoomPercent >= 175}
                className="p-1.5 rounded text-slate-200 hover:text-white hover:bg-white/10 disabled:opacity-40 cursor-pointer"
                title="Aumenta zoom"
                aria-label="Aumenta zoom"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              disabled={pages.length === 0 || printing}
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#B00014] hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              {printing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Printer className="w-3.5 h-3.5" />
              )}
              <span>{printing ? 'Preparazione...' : 'Stampa PDF'}</span>
            </button>

            {onDownload ? (
              <button
                type="button"
                onClick={onDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Scarica</span>
              </button>
            ) : (
              <a
                href={blobUrl}
                download={fileName}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Scarica</span>
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Chiudi anteprima PDF"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Rendered PDF Pages Canvas Area */}
        <div className="flex-1 overflow-auto bg-slate-200/80 p-4 sm:p-6">
          {error ? (
            <div className="max-w-md mx-auto mt-12 bg-white border border-red-200 rounded-2xl p-6 text-center space-y-3">
              <AlertCircle className="w-8 h-8 text-[#B00014] mx-auto" />
              <div className="font-display font-bold text-sm text-[#0B1F42]">
                Anteprima PDF non disponibile
              </div>
              <p className="text-xs text-slate-600">{error}</p>
              {onDownload ? (
                <button
                  type="button"
                  onClick={onDownload}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B1F42] text-white text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Scarica comunque il PDF</span>
                </button>
              ) : (
                <a
                  href={blobUrl}
                  download={fileName}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B1F42] text-white text-xs font-bold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Scarica comunque il PDF</span>
                </a>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-5">
              {pages.map((page) => (
                <div
                  key={page.pageNumber}
                  style={{ width: `${Math.round((820 * zoomPercent) / 100)}px`, maxWidth: '100%' }}
                  className="bg-white shadow-md border border-slate-300/80 rounded-sm overflow-hidden"
                >
                  <img
                    src={page.dataUrl}
                    alt={`${title} - Pagina ${page.pageNumber}`}
                    className="w-full h-auto block select-none"
                    draggable={false}
                  />
                  {totalPages > 1 && (
                    <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 text-right font-mono text-[10px] font-semibold text-slate-500 tabular-nums">
                      Pagina {page.pageNumber} di {totalPages}
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="py-10 flex flex-col items-center gap-2 text-slate-600">
                  <Loader2 className="w-6 h-6 animate-spin text-[#0B1F42]" />
                  <span className="text-xs font-semibold tabular-nums">
                    {totalPages > 0
                      ? `Rendering pagine PDF (${pages.length}/${totalPages})...`
                      : 'Caricamento documento PDF...'}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
