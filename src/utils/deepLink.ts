export type CertificationDeepLinkModule = 'vgf' | 'permuta' | 'riepilogo_sconti';

export interface CertificationDeepLink {
  module: CertificationDeepLinkModule;
  id: string;
}

const SESSION_STORAGE_KEY = 'palmucci_pending_cert_deeplink_v1';
const VALID_MODULES = new Set<CertificationDeepLinkModule>([
  'vgf',
  'permuta',
  'riepilogo_sconti',
]);

/**
 * Builds a direct mobile-ready link that opens the Suite directly on the target
 * module and practice so a certifier can review & certify from their smartphone.
 */
export function buildCertificationDeepLink(
  module: CertificationDeepLinkModule,
  itemId: string
): string {
  const cleanId = itemId.trim();
  if (typeof window === 'undefined' || !window.location?.origin) {
    return cleanId ? `?module=${encodeURIComponent(module)}&id=${encodeURIComponent(cleanId)}` : '';
  }

  try {
    const baseUrl = new URL(window.location.pathname || '/', window.location.origin);
    baseUrl.search = '';
    baseUrl.hash = '';
    baseUrl.searchParams.set('module', module);
    if (cleanId) {
      baseUrl.searchParams.set('id', cleanId);
    }
    return baseUrl.toString();
  } catch {
    return `${window.location.origin}/?module=${encodeURIComponent(module)}&id=${encodeURIComponent(cleanId)}`;
  }
}

/**
 * Reads an incoming deep link from URL query params (persisting it across login redirects
 * via sessionStorage) or falls back to a previously stored pending deep link.
 */
export function readPendingCertificationDeepLink(): CertificationDeepLink | null {
  if (typeof window === 'undefined') return null;

  try {
    const params = new URLSearchParams(window.location.search);
    const rawModule = (params.get('module') || '').trim() as CertificationDeepLinkModule;
    const rawId = (params.get('id') || '').trim();
    if (VALID_MODULES.has(rawModule) && rawId.length > 0 && rawId.length <= 128) {
      const parsed: CertificationDeepLink = { module: rawModule, id: rawId };
      try {
        window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(parsed));
      } catch {
        // Ignore storage quota / private mode restrictions
      }
      return parsed;
    }
  } catch {
    // Ignore malformed search params
  }

  try {
    const stored = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!stored) return null;
    const parsed = JSON.parse(stored) as Partial<CertificationDeepLink>;
    if (
      parsed &&
      parsed.module &&
      VALID_MODULES.has(parsed.module) &&
      typeof parsed.id === 'string' &&
      parsed.id.trim().length > 0
    ) {
      return { module: parsed.module, id: parsed.id.trim() };
    }
  } catch {
    // Ignore invalid JSON
  }

  return null;
}

/**
 * Clears the deep link from sessionStorage and browser URL once opened.
 */
export function clearPendingCertificationDeepLink(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }

  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('module') || url.searchParams.has('id')) {
      url.searchParams.delete('module');
      url.searchParams.delete('id');
      window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
    }
  } catch {
    // Ignore history API restrictions
  }
}

/**
 * Builds a shareable online URL pointing directly to the Operational Manual
 * (or to a specific chapter when sectionId is provided).
 */
export function buildManualShareUrl(sectionId?: string): string {
  const cleanSection = (sectionId || '').trim();
  const paramValue = cleanSection || '1';
  if (typeof window === 'undefined' || !window.location?.origin) {
    return `?manuale=${encodeURIComponent(paramValue)}`;
  }

  try {
    const baseUrl = new URL(window.location.pathname || '/', window.location.origin);
    baseUrl.search = '';
    baseUrl.hash = '';
    baseUrl.searchParams.set('manuale', paramValue);
    return baseUrl.toString();
  } catch {
    return `${window.location.origin}/?manuale=${encodeURIComponent(paramValue)}`;
  }
}

/**
 * Checks whether the current URL requests direct access to the online Operational Manual
 * via `?manuale=1` or `?manuale=<sectionId>`.
 */
export function readManualUrlRequest(): { open: boolean; sectionId: string | null } {
  if (typeof window === 'undefined') {
    return { open: false, sectionId: null };
  }

  try {
    const params = new URLSearchParams(window.location.search);
    if (!params.has('manuale')) {
      return { open: false, sectionId: null };
    }
    const raw = (params.get('manuale') || '').trim();
    if (!raw || raw === '1' || raw.toLowerCase() === 'true') {
      return { open: true, sectionId: null };
    }
    return { open: true, sectionId: raw };
  } catch {
    return { open: false, sectionId: null };
  }
}

/**
 * Removes `?manuale=...` from the browser address bar when returning to login or Suite.
 */
export function clearManualUrlParam(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('manuale')) {
      url.searchParams.delete('manuale');
      window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
    }
  } catch {
    // Ignore history API restrictions
  }
}

