const LOCAL_HOST_PATTERN =
  /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|::1|[^/:]+\.local)(:\d+)?(\/.*|\?.*|#.*)?$/i;
const HOST_WITH_PORT_PATTERN = /^[a-z0-9.-]+:\d+(\/.*|\?.*|#.*)?$/i;
const IPV4_PATTERN = /^(\d{1,3}\.){3}\d{1,3}(:\d+)?(\/.*|\?.*|#.*)?$/;
const EXPLICIT_SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:\/\//i;

/**
 * Normalizes user-entered URLs, preferring http:// for local dev hosts/ports
 * and https:// for regular domains.
 */
export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  // Leave other explicit non-http schemes alone so isSimulatableUrl can reject them safely.
  if (EXPLICIT_SCHEME_PATTERN.test(trimmed)) {
    return trimmed;
  }

  const normalizedBare = trimmed === '::1' ? '[::1]' : trimmed;
  const shouldUseHttp =
    LOCAL_HOST_PATTERN.test(normalizedBare) ||
    HOST_WITH_PORT_PATTERN.test(normalizedBare) ||
    IPV4_PATTERN.test(normalizedBare);

  return `${shouldUseHttp ? 'http' : 'https'}://${normalizedBare}`;
}

/**
 * Returns true only for HTTP(S) URLs safe to embed inside the workbench.
 */
export function isSimulatableUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Extracts the ?url= target from a workbench URL, returning '' if absent or invalid.
 */
export function extractWorkbenchTargetUrl(workbenchUrl: string): string {
  try {
    const parsed = new URL(workbenchUrl);
    const rawTarget = parsed.searchParams.get('url');
    if (!rawTarget) return '';
    return isSimulatableUrl(rawTarget) ? rawTarget : '';
  } catch {
    return '';
  }
}

/**
 * Formats a URL into a compact host + path display string for UI headers.
 */
export function formatDisplayHost(url: string): string {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname === '/' ? '' : parsed.pathname;
    return `${parsed.host}${path}`;
  } catch {
    return url;
  }
}
