import { formatDisplayHost, isSimulatableUrl } from './url';

export const MAX_TAB_NAME_LENGTH = 80;

/**
 * Collapses whitespace/newlines, trims, and truncates a tab name for browser tab display.
 */
export function sanitizeTabName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_TAB_NAME_LENGTH);
}

/**
 * Reads and sanitizes the optional ?name= parameter from the workbench URL.
 */
export function extractWorkbenchTabName(workbenchUrl: string): string {
  try {
    const parsed = new URL(workbenchUrl);
    const rawName = parsed.searchParams.get('name');
    if (!rawName) return '';
    return sanitizeTabName(rawName);
  } catch {
    return '';
  }
}

export interface FormatDocumentTitleInput {
  customTabName: string;
  pageTitle: string;
  activeUrl: string;
}

/**
 * Formats the Chrome tab document.title using custom name, synced page title, host, or ModeGrid fallback.
 */
export function formatDocumentTitle({
  customTabName,
  pageTitle,
  activeUrl,
}: FormatDocumentTitleInput): string {
  const custom = sanitizeTabName(customTabName);
  if (custom) {
    return `${custom} · ModeGrid`;
  }

  const title = sanitizeTabName(pageTitle);
  if (title) {
    return `${title} · ModeGrid`;
  }

  if (isSimulatableUrl(activeUrl)) {
    return `${formatDisplayHost(activeUrl)} · ModeGrid`;
  }

  return 'ModeGrid';
}
