export interface FitContainer {
  width: number;
  height: number;
}

export interface FitOptions {
  gap?: number;
  paddingX?: number;
  paddingY?: number;
  headerHeight?: number;
  maxScale?: number;
  minScale?: number;
}

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 1.5;

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoom * 100) / 100));
}

/**
 * Parses a custom zoom percentage string (e.g. "80", "125%") into a clamped
 * scale factor, or returns null when the input is invalid.
 */
export function parseZoomPercent(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s*%$/, '');
  if (!cleaned) return null;

  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;

  return clampZoom(parsed / 100);
}

/**
 * Computes a single clean scale factor so all device frames fit comfortably
 * side-by-side inside the available stage without overlapping chrome.
 */
export function computeFitScale(
  items: Array<{ width: number; height: number }>,
  container: FitContainer,
  options: FitOptions = {}
): number {
  if (items.length === 0 || container.width <= 0 || container.height <= 0) {
    return 1;
  }

  const {
    gap = 28,
    paddingX = 56,
    paddingY = 48,
    headerHeight = 40,
    maxScale = 1,
    minScale = 0.2,
  } = options;

  const availableWidth = Math.max(120, container.width - paddingX - gap * (items.length - 1));
  const availableHeight = Math.max(120, container.height - paddingY - headerHeight);

  const totalContentWidth = items.reduce((sum, item) => sum + Math.max(1, item.width), 0);
  const maxContentHeight = items.reduce((max, item) => Math.max(max, Math.max(1, item.height)), 1);

  const widthScale = availableWidth / totalContentWidth;
  const heightScale = availableHeight / maxContentHeight;

  const rawScale = Math.min(widthScale, heightScale, maxScale);
  const clamped = Math.max(minScale, Math.min(maxScale, rawScale));

  return Math.floor(clamped * 1000) / 1000;
}
