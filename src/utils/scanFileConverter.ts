/**
 * Client-side converter for office scanner files (PDF, TIFF) and all common raster image formats
 * (JPG/JPEG, PNG, WEBP, BMP, GIF, AVIF, JFIF, browser-decoded HEIC) into clean, compressed JPEG
 * Data URLs or Blobs compatible with Firestore/GCS storage, previews, and PDF generation.
 */

export const SCAN_IMAGE_ACCEPT =
  'image/*,application/pdf,.pdf,.tif,.tiff,.jpg,.jpeg,.png,.webp,.bmp,.gif,.avif,.jfif';

export const FINANCING_SCAN_ACCEPT =
  'application/pdf,.pdf,image/*,.tif,.tiff,.jpg,.jpeg,.png,.webp,.bmp,.gif,.avif,.jfif';

const MAX_RAW_SCAN_INPUT_BYTES = 35 * 1024 * 1024; // 35 MB safety ceiling for raw scanner files

export function isPdfScanFile(file: File): boolean {
  const lower = (file.name || '').toLowerCase();
  return file.type === 'application/pdf' || lower.endsWith('.pdf');
}

export function isTiffScanFile(file: File): boolean {
  const lower = (file.name || '').toLowerCase();
  return (
    file.type === 'image/tiff' ||
    file.type === 'image/x-tiff' ||
    lower.endsWith('.tif') ||
    lower.endsWith('.tiff')
  );
}

export function isRasterImageFile(file: File): boolean {
  const lower = (file.name || '').toLowerCase();
  return (
    file.type.startsWith('image/') ||
    /\.(jpe?g|png|webp|bmp|gif|avif|jfif|heic|heif|ico)$/i.test(lower)
  );
}

function drawSourceToJpegDataUrl(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  maxDim: number,
  maxDataUrlLen: number
): string {
  if (srcW <= 0 || srcH <= 0) {
    throw new Error('Dimensioni immagine non valide.');
  }

  let currentMaxDim = maxDim;
  for (let resizePass = 0; resizePass < 2; resizePass += 1) {
    let targetW = srcW;
    let targetH = srcH;
    if (targetW > currentMaxDim || targetH > currentMaxDim) {
      if (targetW >= targetH) {
        targetH = Math.max(1, Math.round((targetH * currentMaxDim) / targetW));
        targetW = currentMaxDim;
      } else {
        targetW = Math.max(1, Math.round((targetW * currentMaxDim) / targetH));
        targetH = currentMaxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas grafico non disponibile nel browser.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(source, 0, 0, targetW, targetH);

    let quality = 0.85;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > maxDataUrlLen && quality > 0.42) {
      quality = Number((quality - 0.1).toFixed(2));
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    if (dataUrl.length <= maxDataUrlLen) {
      return dataUrl;
    }

    currentMaxDim = Math.round(currentMaxDim * 0.75);
  }

  throw new Error('File troppo pesante anche dopo la compressione automatica.');
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Impossibile convertire la scansione in JPEG.'));
        }
      },
      'image/jpeg',
      quality
    );
  });
}

async function decodeRasterImageToJpegDataUrl(
  file: File,
  maxDim: number,
  maxDataUrlLen: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        URL.revokeObjectURL(objectUrl);
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const dataUrl = drawSourceToJpegDataUrl(img, w, h, maxDim, maxDataUrlLen);
        resolve(dataUrl);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Errore durante la compressione immagine.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const isHeic = /\.(heic|heif)$/i.test(file.name || '');
      reject(
        new Error(
          isHeic
            ? `Il formato HEIC/HEIF ("${file.name}") non è supportato direttamente da questo browser. Salvalo come JPG o PDF.`
            : `Formato immagine non leggibile per "${file.name}". Usa JPG, PNG, WEBP, BMP, TIFF o PDF.`
        )
      );
    };
    img.src = objectUrl;
  });
}

async function loadTiffCanvases(file: File, maxPages: number): Promise<HTMLCanvasElement[]> {
  const utifModule = await import('utif');
  const UTIF = utifModule.default || utifModule;

  const buffer = await file.arrayBuffer();
  const ifds = UTIF.decode(buffer);
  if (!ifds || ifds.length === 0) {
    throw new Error(`La scansione TIFF "${file.name}" non contiene pagine valide.`);
  }

  const canvases: HTMLCanvasElement[] = [];
  const limit = Math.min(ifds.length, Math.max(1, maxPages));

  for (let i = 0; i < limit; i += 1) {
    const ifd = ifds[i];
    UTIF.decodeImage(buffer, ifd);
    const width = Number(ifd.width) || 0;
    const height = Number(ifd.height) || 0;
    if (width <= 0 || height <= 0) {
      continue;
    }
    const rgba = UTIF.toRGBA8(ifd);
    const rawCanvas = document.createElement('canvas');
    rawCanvas.width = width;
    rawCanvas.height = height;
    const rawCtx = rawCanvas.getContext('2d');
    if (!rawCtx) {
      throw new Error('Canvas grafico non disponibile nel browser.');
    }
    const clamped = new Uint8ClampedArray(rgba.length);
    clamped.set(rgba);
    const imgData = new ImageData(clamped, width, height);
    rawCtx.putImageData(imgData, 0, 0);
    canvases.push(rawCanvas);
  }

  if (canvases.length === 0) {
    throw new Error(`Impossibile decodificare la scansione TIFF "${file.name}".`);
  }

  return canvases;
}

async function renderPdfToJpegDataUrls(
  file: File,
  maxPages: number,
  maxDim: number,
  maxDataUrlLen: number
): Promise<string[]> {
  const [pdfjs, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);

  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
  }

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
  });

  try {
    const pdfDoc = await loadingTask.promise;
    const pageCount = Math.min(pdfDoc.numPages, Math.max(1, maxPages));
    const results: string[] = [];

    for (let pageNum = 1; pageNum <= pageCount; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const longestSide = Math.max(baseViewport.width, baseViewport.height, 1);
      const scale = Math.min(2.6, Math.max(1.0, maxDim / longestSide));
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

      const dataUrl = drawSourceToJpegDataUrl(
        canvas,
        canvas.width,
        canvas.height,
        maxDim,
        maxDataUrlLen
      );
      results.push(dataUrl);
      page.cleanup();
    }

    if (results.length === 0) {
      throw new Error(`Il PDF "${file.name}" non contiene pagine leggibili.`);
    }

    return results;
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (/password/i.test(msg)) {
      throw new Error(
        `Il PDF "${file.name}" è protetto da password. Rimuovi la protezione prima di caricarlo.`
      );
    }
    throw new Error(
      msg && msg.startsWith('Il PDF')
        ? msg
        : `Impossibile convertire la scansione PDF "${file.name}". Verifica che il file non sia danneggiato.`
    );
  } finally {
    await loadingTask.destroy().catch(() => undefined);
  }
}

/**
 * Converts a single uploaded photo or scanner file (JPG, PNG, WEBP, BMP, GIF, TIFF, or PDF)
 * into one or more compressed JPEG Data URLs (up to `maxPages` for multi-page PDF/TIFF scans).
 */
export async function convertImageOrScanFileToJpegDataUrls(
  file: File,
  options?: {
    maxPages?: number;
    maxDim?: number;
    maxDataUrlLen?: number;
  }
): Promise<string[]> {
  const maxPages = options?.maxPages ?? 1;
  const maxDim = options?.maxDim ?? 1400;
  const maxDataUrlLen = options?.maxDataUrlLen ?? 3_500_000;

  if (file.size <= 0) {
    throw new Error(`Il file "${file.name}" risulta vuoto.`);
  }
  if (file.size > MAX_RAW_SCAN_INPUT_BYTES) {
    throw new Error(
      `Il file "${file.name}" supera i 35 MB. Riduci la risoluzione dello scanner prima di caricarlo.`
    );
  }

  if (isPdfScanFile(file)) {
    return renderPdfToJpegDataUrls(file, maxPages, maxDim, maxDataUrlLen);
  }

  if (isTiffScanFile(file)) {
    const canvases = await loadTiffCanvases(file, maxPages);
    return canvases.map((rawCanvas) =>
      drawSourceToJpegDataUrl(rawCanvas, rawCanvas.width, rawCanvas.height, maxDim, maxDataUrlLen)
    );
  }

  if (isRasterImageFile(file)) {
    const dataUrl = await decodeRasterImageToJpegDataUrl(file, maxDim, maxDataUrlLen);
    return [dataUrl];
  }

  throw new Error(
    `Formato non supportato per "${file.name}". Carica immagini (JPG, PNG, WEBP, BMP, GIF) oppure scansioni PDF o TIFF.`
  );
}

/**
 * Converts a scanner TIFF file (single-page or multi-page — stacked vertically if <= 4 pages)
 * into a single compressed JPEG Blob for document archiving (e.g. Istruttoria Finanziamento).
 */
export async function convertTiffFileToJpegBlob(
  file: File,
  maxTargetBytes = 3_600_000,
  maxHardBytes = 4_000_000
): Promise<{ blob: Blob; sizeBytes: number }> {
  if (file.size <= 0) {
    throw new Error(`Il file "${file.name}" risulta vuoto.`);
  }
  if (file.size > MAX_RAW_SCAN_INPUT_BYTES) {
    throw new Error(`La scansione TIFF "${file.name}" supera il limite di 35 MB.`);
  }

  const pageCanvases = await loadTiffCanvases(file, 4);

  // If multi-page TIFF, stack pages cleanly with a subtle divider so no scanned page is lost
  let compositeCanvas: HTMLCanvasElement;
  if (pageCanvases.length === 1) {
    compositeCanvas = pageCanvases[0];
  } else {
    const gap = 16;
    const maxW = Math.max(...pageCanvases.map((c) => c.width));
    const totalH =
      pageCanvases.reduce((acc, c) => acc + c.height, 0) + gap * (pageCanvases.length - 1);
    compositeCanvas = document.createElement('canvas');
    compositeCanvas.width = maxW;
    compositeCanvas.height = totalH;
    const compCtx = compositeCanvas.getContext('2d');
    if (!compCtx) {
      throw new Error('Canvas grafico non disponibile nel browser.');
    }
    compCtx.fillStyle = '#FFFFFF';
    compCtx.fillRect(0, 0, maxW, totalH);
    let offsetY = 0;
    for (const c of pageCanvases) {
      const offsetX = Math.round((maxW - c.width) / 2);
      compCtx.drawImage(c, offsetX, offsetY);
      offsetY += c.height + gap;
    }
  }

  let maxDim = 2000;
  let quality = 0.86;
  let blob: Blob | null = null;

  const outCanvas = document.createElement('canvas');
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('Browser non compatibile con la compressione immagini.');
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const scale = Math.min(1, maxDim / Math.max(compositeCanvas.width, compositeCanvas.height));
    outCanvas.width = Math.max(1, Math.round(compositeCanvas.width * scale));
    outCanvas.height = Math.max(1, Math.round(compositeCanvas.height * scale));
    outCtx.fillStyle = '#FFFFFF';
    outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
    outCtx.drawImage(compositeCanvas, 0, 0, outCanvas.width, outCanvas.height);

    blob = await canvasToJpegBlob(outCanvas, quality);
    if (blob.size <= maxTargetBytes) {
      break;
    }
    maxDim = Math.round(maxDim * 0.8);
    quality = Math.max(0.55, quality - 0.1);
  }

  if (!blob || blob.size > maxHardBytes) {
    throw new Error(
      'Scansione TIFF troppo pesante anche dopo l’ottimizzazione (limite 4 MB). Riduci la risoluzione dello scanner.'
    );
  }

  return { blob, sizeBytes: blob.size };
}
