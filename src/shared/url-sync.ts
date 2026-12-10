import { isSimulatableUrl } from './url';

export interface EvaluateFrameNavigationInput {
  sourceId: string;
  url: string;
  activeIds: string[];
  now?: number;
}

export interface FrameSyncDecision {
  shouldSync: boolean;
  siblingIds: string[];
}

interface SuppressionEntry {
  targetUrl: string;
  expiresAt: number;
}

export const SIBLING_SUPPRESS_MS = 1500;
export const POST_COMMIT_SETTLE_MS = 350;

/**
 * Coordinates URL mirroring across active ModeGrid device frames while
 * suppressing echo/redirect navigations from programmatically synced siblings.
 */
export class FrameUrlSyncCoordinator {
  private lastSyncedUrl = '';
  private suppressedFrames = new Map<string, SuppressionEntry>();

  private pruneExpired(now: number): void {
    for (const [id, entry] of this.suppressedFrames) {
      if (entry.expiresAt <= now) {
        this.suppressedFrames.delete(id);
      }
    }
  }

  setCanonicalUrl(url: string, now = Date.now()): void {
    this.lastSyncedUrl = isSimulatableUrl(url) ? url : '';
    this.pruneExpired(now);
  }

  reset(): void {
    this.lastSyncedUrl = '';
    this.suppressedFrames.clear();
  }

  removeDevice(instanceId: string): void {
    this.suppressedFrames.delete(instanceId);
  }

  evaluateNavigation({
    sourceId,
    url,
    activeIds,
    now = Date.now(),
  }: EvaluateFrameNavigationInput): FrameSyncDecision {
    if (!sourceId || !isSimulatableUrl(url)) {
      return { shouldSync: false, siblingIds: [] };
    }

    this.pruneExpired(now);

    const suppression = this.suppressedFrames.get(sourceId);
    if (suppression && suppression.expiresAt > now) {
      if (suppression.targetUrl === url) {
        suppression.expiresAt = Math.min(suppression.expiresAt, now + POST_COMMIT_SETTLE_MS);
      }
      return { shouldSync: false, siblingIds: [] };
    }

    if (url === this.lastSyncedUrl) {
      return { shouldSync: false, siblingIds: [] };
    }

    this.lastSyncedUrl = url;
    const siblingIds = activeIds.filter((id) => id !== sourceId);

    for (const siblingId of siblingIds) {
      this.suppressedFrames.set(siblingId, {
        targetUrl: url,
        expiresAt: now + SIBLING_SUPPRESS_MS,
      });
    }

    return { shouldSync: true, siblingIds };
  }
}
