import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Storage, type Bucket } from '@google-cloud/storage';

export const MAX_GCS_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB (raw binary, safely below Vercel 4.5 MB body limit)

const FIREBASE_PROJECT_ID = 'spartan-lotus-mpjks';
const FIREBASE_CERT_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export type AllowedGcsFolder = 'dip' | 'financing' | 'tradeins' | 'privacy';

const ALLOWED_FOLDERS = new Set<AllowedGcsFolder>(['dip', 'financing', 'tradeins', 'privacy']);
const SEGMENT_REGEX = /^[a-zA-Z0-9_-]{2,80}$/;
const GCS_PATH_REGEX = /^(dip|financing|tradeins|privacy)\/[a-zA-Z0-9_-]{2,80}\/[a-zA-Z0-9._-]{1,180}$/;

const ALLOWED_MIME_TYPES = new Set<string>([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const FOLDER_ALLOWED_MIMES: Record<AllowedGcsFolder, ReadonlySet<string>> = {
  dip: new Set(['application/pdf']),
  privacy: new Set(['application/pdf']),
  financing: new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  tradeins: new Set(['image/jpeg', 'image/png', 'image/webp']),
};

const MIME_TO_EXT: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

interface FirebaseAuthUser {
  uid: string;
  email?: string;
}

class HttpError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

let cachedBucket: Bucket | null = null;
let cachedBucketSignature = '';

function stripEnvQuotes(raw: string): string {
  let val = raw.trim();
  if (val.endsWith(',')) {
    val = val.slice(0, -1).trim();
  }
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  return val;
}

function normalizePrivateKey(raw: string): string {
  let key = raw.trim();
  if (key.startsWith('{') && key.endsWith('}')) {
    try {
      const parsed = JSON.parse(key) as { private_key?: unknown };
      if (typeof parsed.private_key === 'string' && parsed.private_key.trim()) {
        key = parsed.private_key.trim();
      }
    } catch {
      // fall through to standard string normalization
    }
  }
  if (key.endsWith(',')) {
    key = key.slice(0, -1).trim();
  }
  while (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1).trim();
  }
  key = key.replace(/\\\\n/g, '\n').replace(/\\n/g, '\n').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  return key.trim();
}

function getGcsBucket(): Bucket {
  const rawPrivateKey = process.env.GCS_PRIVATE_KEY ?? '';
  let jsonCreds: { project_id?: string; client_email?: string; private_key?: string } | null = null;
  if (rawPrivateKey.trim().startsWith('{') && rawPrivateKey.trim().endsWith('}')) {
    try {
      jsonCreds = JSON.parse(rawPrivateKey.trim()) as {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
    } catch {
      jsonCreds = null;
    }
  }

  const projectId = stripEnvQuotes(process.env.GCS_PROJECT_ID ?? jsonCreds?.project_id ?? '');
  const clientEmail = stripEnvQuotes(process.env.GCS_CLIENT_EMAIL ?? jsonCreds?.client_email ?? '');
  const bucketName = stripEnvQuotes(process.env.GCS_BUCKET_NAME ?? '');
  const privateKey = normalizePrivateKey(rawPrivateKey);

  if (!projectId || !clientEmail || !privateKey || !bucketName) {
    throw new HttpError(
      503,
      'Configurazione Google Cloud Storage incompleta sul server. Verifica le variabili GCS_PROJECT_ID, GCS_CLIENT_EMAIL, GCS_PRIVATE_KEY e GCS_BUCKET_NAME.',
    );
  }

  const signature = `${projectId}|${clientEmail}|${bucketName}|${privateKey.length}`;
  if (cachedBucket && cachedBucketSignature === signature) {
    return cachedBucket;
  }

  const storage = new Storage({
    projectId,
    credentials: {
      client_email: clientEmail,
      private_key: privateKey,
    },
  });

  cachedBucket = storage.bucket(bucketName);
  cachedBucketSignature = signature;
  return cachedBucket;
}

let cachedCerts: Record<string, string> = {};
let certsExpiresAtMs = 0;

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && Object.keys(cachedCerts).length > 0 && now < certsExpiresAtMs) {
    return cachedCerts;
  }

  const response = await fetch(FIREBASE_CERT_URL, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new HttpError(503, 'Impossibile verificare la sessione utente al momento.');
  }

  const json = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get('cache-control') ?? '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Number.parseInt(maxAgeMatch[1], 10)) : 3600;

  cachedCerts = json;
  certsExpiresAtMs = now + maxAgeSec * 1000;
  return cachedCerts;
}

function decodeBase64Url(segment: string): Buffer {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export async function verifyFirebaseBearerToken(req: IncomingMessage): Promise<FirebaseAuthUser> {
  const authHeader = req.headers.authorization;
  const headerValue = Array.isArray(authHeader) ? authHeader[0] : authHeader;

  if (!headerValue || !headerValue.startsWith('Bearer ')) {
    throw new HttpError(401, 'Autenticazione richiesta per accedere ai documenti.');
  }

  const token = headerValue.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new HttpError(401, 'Token di autenticazione non valido.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: { alg?: unknown; kid?: unknown };
  let payload: {
    aud?: unknown;
    iss?: unknown;
    sub?: unknown;
    exp?: unknown;
    iat?: unknown;
    auth_time?: unknown;
    email?: unknown;
  };

  try {
    header = JSON.parse(decodeBase64Url(headerB64).toString('utf8'));
    payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8'));
  } catch {
    throw new HttpError(401, 'Token di autenticazione non leggibile.');
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new HttpError(401, 'Algoritmo o chiave del token non supportati.');
  }

  let certs = await getFirebasePublicCerts(false);
  let cert = certs[header.kid];
  if (!cert) {
    certs = await getFirebasePublicCerts(true);
    cert = certs[header.kid];
  }
  if (!cert) {
    throw new HttpError(401, 'Chiave di firma del token non riconosciuta.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = decodeBase64Url(signatureB64);
  if (!verifier.verify(cert, signature)) {
    throw new HttpError(401, 'Firma del token di autenticazione non valida.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;

  if (
    payload.aud !== FIREBASE_PROJECT_ID ||
    payload.iss !== expectedIssuer ||
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    payload.sub.length > 128 ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300 ||
    (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300)
  ) {
    throw new HttpError(401, 'Sessione utente scaduta o non valida. Effettua nuovamente il login.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
  };
}

function detectMimeFromMagicBytes(buf: Buffer): string | null {
  if (buf.length >= 5) {
    // %PDF-
    if (
      buf[0] === 0x25 &&
      buf[1] === 0x50 &&
      buf[2] === 0x44 &&
      buf[3] === 0x46 &&
      buf[4] === 0x2d
    ) {
      return 'application/pdf';
    }
  }
  if (buf.length >= 3) {
    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      return 'image/jpeg';
    }
  }
  if (buf.length >= 8) {
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    ) {
      return 'image/png';
    }
  }
  if (buf.length >= 12) {
    // WebP: RIFF....WEBP
    if (
      buf[0] === 0x52 &&
      buf[1] === 0x49 &&
      buf[2] === 0x46 &&
      buf[3] === 0x46 &&
      buf[8] === 0x57 &&
      buf[9] === 0x45 &&
      buf[10] === 0x42 &&
      buf[11] === 0x50
    ) {
      return 'image/webp';
    }
  }
  return null;
}

function sanitizeDisplayFileName(rawName: string | null, fallbackName: string): string {
  const cleaned = (rawName ?? '')
    .replace(/[\r\n\0/\\]+/g, ' ')
    .replace(/[^a-zA-Z0-9._ ()-]/g, '_')
    .trim()
    .slice(0, 140);
  return cleaned || fallbackName;
}

function validateGcsPath(rawPath: string | null): string {
  const normalized = (rawPath ?? '').trim();
  if (
    !normalized ||
    normalized.includes('..') ||
    normalized.includes('//') ||
    normalized.includes('\\') ||
    normalized.includes('\0') ||
    !GCS_PATH_REGEX.test(normalized)
  ) {
    throw new HttpError(400, 'Percorso del file non valido.');
  }
  return normalized;
}

function getSearchParams(req: IncomingMessage): URLSearchParams {
  const url = new URL(req.url ?? '/', 'http://localhost');
  return url.searchParams;
}

async function readRawRequestBody(
  req: IncomingMessage,
  preParsedBody?: Buffer,
): Promise<Buffer> {
  if (preParsedBody && Buffer.isBuffer(preParsedBody)) {
    if (preParsedBody.length === 0) {
      throw new HttpError(400, 'File vuoto o mancante.');
    }
    if (preParsedBody.length > MAX_GCS_UPLOAD_BYTES) {
      throw new HttpError(413, 'Il file supera la dimensione massima consentita di 4 MB.');
    }
    return preParsedBody;
  }

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk: Buffer | string) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > MAX_GCS_UPLOAD_BYTES) {
        settled = true;
        reject(new HttpError(413, 'Il file supera la dimensione massima consentita di 4 MB.'));
        req.resume();
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      if (total === 0) {
        reject(new HttpError(400, 'File vuoto o mancante.'));
        return;
      }
      resolve(Buffer.concat(chunks, total));
    });

    req.on('error', () => {
      if (settled) return;
      settled = true;
      reject(new HttpError(400, 'Errore durante la lettura del file caricato.'));
    });
  });
}

function sendJson(res: ServerResponse, statusCode: number, body: Record<string, unknown>): void {
  if (res.headersSent) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function handleError(res: ServerResponse, err: unknown): void {
  if (err instanceof HttpError) {
    sendJson(res, err.statusCode, { error: err.message });
    return;
  }
  const code = typeof err === 'object' && err !== null && 'code' in err ? (err as { code?: unknown }).code : undefined;
  if (code === 404) {
    sendJson(res, 404, { error: 'Documento non trovato su Google Cloud Storage.' });
    return;
  }
  const rawMsg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  const lowerMsg = rawMsg.toLowerCase();
  if (
    lowerMsg.includes('invalid_grant') ||
    lowerMsg.includes('invalid jwt') ||
    lowerMsg.includes('decoder routines') ||
    lowerMsg.includes('unsupported') ||
    lowerMsg.includes('account not found')
  ) {
    cachedBucket = null;
    cachedBucketSignature = '';
    console.warn('[GCS Storage Auth Warning]', rawMsg);
    sendJson(res, 503, {
      code: 'GCS_AUTH_ERROR',
      error:
        'Credenziali Google Cloud Storage non valide o chiave Service Account revocata (invalid_grant). Verifica GCS_CLIENT_EMAIL e GCS_PRIVATE_KEY.',
    });
    return;
  }
  console.error('[GCS Storage API Error]', rawMsg);
  sendJson(res, 500, {
    error: 'Errore interno durante l’operazione su Google Cloud Storage.',
  });
}

export async function handleStorageUpload(
  req: IncomingMessage,
  res: ServerResponse,
  preParsedBody?: Buffer,
): Promise<void> {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      throw new HttpError(405, 'Metodo non consentito.');
    }

    const authUser = await verifyFirebaseBearerToken(req);
    const params = getSearchParams(req);

    const folder = (params.get('folder') ?? '').trim() as AllowedGcsFolder;
    const entityId = (params.get('entityId') ?? '').trim();
    const docId = (params.get('docId') ?? '').trim();
    const rawFileName = params.get('fileName');

    if (!ALLOWED_FOLDERS.has(folder)) {
      throw new HttpError(400, 'Cartella di destinazione non valida.');
    }
    if (!SEGMENT_REGEX.test(entityId) || !SEGMENT_REGEX.test(docId)) {
      throw new HttpError(400, 'Identificativo pratica o documento non valido.');
    }

    const buffer = await readRawRequestBody(req, preParsedBody);
    const detectedMime = detectMimeFromMagicBytes(buffer);
    if (!detectedMime || !ALLOWED_MIME_TYPES.has(detectedMime)) {
      throw new HttpError(
        400,
        'Formato file non supportato. Sono consentiti esclusivamente file PDF, JPG, PNG o WEBP.',
      );
    }

    const allowedForFolder = FOLDER_ALLOWED_MIMES[folder];
    if (!allowedForFolder.has(detectedMime)) {
      throw new HttpError(
        400,
        folder === 'dip'
          ? 'Per i fascicoli D.I.P. sono consentiti solo file PDF validi.'
          : folder === 'privacy'
            ? 'Per la modulistica Privacy Finanziarie sono consentiti solo file PDF validi.'
            : 'Formato file non ammesso per questa sezione.',
      );
    }

    const ext = MIME_TO_EXT[detectedMime];
    const gcsPath = validateGcsPath(`${folder}/${entityId}/${docId}.${ext}`);
    const safeFileName = sanitizeDisplayFileName(rawFileName, `${docId}.${ext}`);

    const bucket = getGcsBucket();
    const file = bucket.file(gcsPath);

    await file.save(buffer, {
      resumable: false,
      contentType: detectedMime,
      metadata: {
        cacheControl: 'private, max-age=3600',
        metadata: {
          uploadedByUid: authUser.uid,
          originalFileName: safeFileName,
        },
      },
    });

    sendJson(res, 200, {
      gcsPath,
      sizeBytes: buffer.length,
      mimeType: detectedMime,
      fileName: safeFileName,
    });
  } catch (err) {
    handleError(res, err);
  }
}

export async function handleStorageFile(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  try {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      throw new HttpError(405, 'Metodo non consentito.');
    }

    await verifyFirebaseBearerToken(req);
    const params = getSearchParams(req);
    const gcsPath = validateGcsPath(params.get('path'));
    const forceDownload = params.get('download') === '1';

    const bucket = getGcsBucket();
    const file = bucket.file(gcsPath);
    const [exists] = await file.exists();
    if (!exists) {
      throw new HttpError(404, 'Documento non trovato nel bucket Google Cloud Storage.');
    }

    const [[metadata], [contents]] = await Promise.all([file.getMetadata(), file.download()]);
    const rawContentType = typeof metadata.contentType === 'string' ? metadata.contentType : '';
    const safeContentType = ALLOWED_MIME_TYPES.has(rawContentType)
      ? rawContentType
      : detectMimeFromMagicBytes(contents) ?? 'application/octet-stream';

    const fallbackName = gcsPath.split('/').pop() ?? 'documento';
    const customMetaName =
      typeof metadata.metadata?.originalFileName === 'string'
        ? metadata.metadata.originalFileName
        : null;
    const downloadName = sanitizeDisplayFileName(params.get('name') ?? customMetaName, fallbackName);
    const asciiName = downloadName.replace(/[^a-zA-Z0-9._ -]/g, '_') || fallbackName;
    const dispositionType = forceDownload || safeContentType === 'application/octet-stream'
      ? 'attachment'
      : 'inline';

    res.statusCode = 200;
    res.setHeader('Content-Type', safeContentType);
    res.setHeader('Content-Length', String(contents.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader(
      'Content-Disposition',
      `${dispositionType}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(downloadName)}`,
    );
    res.end(contents);
  } catch (err) {
    handleError(res, err);
  }
}

export async function handleStorageDelete(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  try {
    if (req.method !== 'DELETE') {
      res.setHeader('Allow', 'DELETE');
      throw new HttpError(405, 'Metodo non consentito.');
    }

    await verifyFirebaseBearerToken(req);
    const params = getSearchParams(req);
    const gcsPath = validateGcsPath(params.get('path'));

    const bucket = getGcsBucket();
    const file = bucket.file(gcsPath);
    await file.delete({ ignoreNotFound: true });

    sendJson(res, 200, { deleted: true, gcsPath });
  } catch (err) {
    handleError(res, err);
  }
}
