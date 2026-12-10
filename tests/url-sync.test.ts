import { describe, expect, it } from 'vitest';
import {
  FrameUrlSyncCoordinator,
  POST_COMMIT_SETTLE_MS,
  SIBLING_SUPPRESS_MS,
} from '../src/shared/url-sync';

describe('FrameUrlSyncCoordinator', () => {
  it('syncs navigation from one device to all sibling active devices', () => {
    const coordinator = new FrameUrlSyncCoordinator();
    coordinator.setCanonicalUrl('http://localhost:3000/', 1000);

    const decision = coordinator.evaluateNavigation({
      sourceId: 'iphone-1',
      url: 'http://localhost:3000/orders',
      activeIds: ['iphone-1', 'ipad-2', 'macbook-3'],
      now: 2000,
    });

    expect(decision).toEqual({
      shouldSync: true,
      siblingIds: ['ipad-2', 'macbook-3'],
    });
  });

  it('ignores non-simulatable URLs and empty sourceId', () => {
    const coordinator = new FrameUrlSyncCoordinator();
    coordinator.setCanonicalUrl('http://localhost:3000/', 1000);

    expect(
      coordinator.evaluateNavigation({
        sourceId: '',
        url: 'http://localhost:3000/orders',
        activeIds: ['iphone-1', 'macbook-2'],
        now: 2000,
      })
    ).toEqual({ shouldSync: false, siblingIds: [] });

    expect(
      coordinator.evaluateNavigation({
        sourceId: 'iphone-1',
        url: 'about:blank',
        activeIds: ['iphone-1', 'macbook-2'],
        now: 2000,
      })
    ).toEqual({ shouldSync: false, siblingIds: [] });

    expect(
      coordinator.evaluateNavigation({
        sourceId: 'iphone-1',
        url: 'chrome://settings',
        activeIds: ['iphone-1', 'macbook-2'],
        now: 2000,
      })
    ).toEqual({ shouldSync: false, siblingIds: [] });

    expect(
      coordinator.evaluateNavigation({
        sourceId: 'iphone-1',
        url: 'javascript:void(0)',
        activeIds: ['iphone-1', 'macbook-2'],
        now: 2000,
      })
    ).toEqual({ shouldSync: false, siblingIds: [] });
  });

  it('ignores duplicate navigations matching lastSyncedUrl (initial mount, reload, new device)', () => {
    const coordinator = new FrameUrlSyncCoordinator();
    coordinator.setCanonicalUrl('http://localhost:3000/orders', 1000);

    expect(
      coordinator.evaluateNavigation({
        sourceId: 'iphone-1',
        url: 'http://localhost:3000/orders',
        activeIds: ['iphone-1', 'macbook-2'],
        now: 2000,
      })
    ).toEqual({ shouldSync: false, siblingIds: [] });

    expect(
      coordinator.evaluateNavigation({
        sourceId: 'ipad-new',
        url: 'http://localhost:3000/orders',
        activeIds: ['iphone-1', 'macbook-2', 'ipad-new'],
        now: 2100,
      })
    ).toEqual({ shouldSync: false, siblingIds: [] });
  });

  it('suppresses echo and mount-time redirects from synced siblings and settles quickly after commit', () => {
    const coordinator = new FrameUrlSyncCoordinator();
    coordinator.setCanonicalUrl('http://localhost:3000/', 1000);

    // Device 1 navigates -> syncs sibling device 2.
    expect(
      coordinator.evaluateNavigation({
        sourceId: 'iphone-1',
        url: 'http://localhost:3000/login',
        activeIds: ['iphone-1', 'macbook-2'],
        now: 2000,
      })
    ).toEqual({ shouldSync: true, siblingIds: ['macbook-2'] });

    // Sibling reports reaching /login -> suppressed and shortened to POST_COMMIT_SETTLE_MS.
    expect(
      coordinator.evaluateNavigation({
        sourceId: 'macbook-2',
        url: 'http://localhost:3000/login',
        activeIds: ['iphone-1', 'macbook-2'],
        now: 2100,
      })
    ).toEqual({ shouldSync: false, siblingIds: [] });

    // Mount-time SPA redirect inside sibling within settle window is still suppressed.
    expect(
      coordinator.evaluateNavigation({
        sourceId: 'macbook-2',
        url: 'http://localhost:3000/dashboard',
        activeIds: ['iphone-1', 'macbook-2'],
        now: 2100 + POST_COMMIT_SETTLE_MS - 50,
      })
    ).toEqual({ shouldSync: false, siblingIds: [] });

    // After POST_COMMIT_SETTLE_MS (well before SIBLING_SUPPRESS_MS), a user click in sibling syncs.
    expect(2100 + POST_COMMIT_SETTLE_MS + 10).toBeLessThan(2000 + SIBLING_SUPPRESS_MS);
    expect(
      coordinator.evaluateNavigation({
        sourceId: 'macbook-2',
        url: 'http://localhost:3000/pricing',
        activeIds: ['iphone-1', 'macbook-2'],
        now: 2100 + POST_COMMIT_SETTLE_MS + 10,
      })
    ).toEqual({ shouldSync: true, siblingIds: ['iphone-1'] });
  });

  it('allows immediate re-sync to a previously visited URL after reset', () => {
    const coordinator = new FrameUrlSyncCoordinator();
    coordinator.setCanonicalUrl('http://localhost:3000/home', 1000);

    // Sync toggled off then back on -> reset() clears lastSyncedUrl and suppressions.
    coordinator.reset();

    expect(
      coordinator.evaluateNavigation({
        sourceId: 'iphone-1',
        url: 'http://localhost:3000/home',
        activeIds: ['iphone-1', 'macbook-2'],
        now: 2000,
      })
    ).toEqual({ shouldSync: true, siblingIds: ['macbook-2'] });
  });

  it('clears suppression when a device is removed via removeDevice', () => {
    const coordinator = new FrameUrlSyncCoordinator();
    coordinator.setCanonicalUrl('http://localhost:3000/', 1000);

    // Syncing to /orders suppresses macbook-2.
    expect(
      coordinator.evaluateNavigation({
        sourceId: 'iphone-1',
        url: 'http://localhost:3000/orders',
        activeIds: ['iphone-1', 'macbook-2'],
        now: 2000,
      })
    ).toEqual({ shouldSync: true, siblingIds: ['macbook-2'] });

    coordinator.removeDevice('macbook-2');

    // Immediately re-added or reusing id within SIBLING_SUPPRESS_MS is no longer suppressed.
    expect(
      coordinator.evaluateNavigation({
        sourceId: 'macbook-2',
        url: 'http://localhost:3000/customers',
        activeIds: ['iphone-1', 'macbook-2'],
        now: 2100,
      })
    ).toEqual({ shouldSync: true, siblingIds: ['iphone-1'] });
  });
});
