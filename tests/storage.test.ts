import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  STORAGE_KEY,
  buildDefaultPreferences,
  loadPreferences,
  loadPreferencesSync,
  savePreferences,
} from '../src/shared/storage';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('preferences localStorage persistence', () => {
  const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: createMemoryStorage(),
    });
  });

  afterEach(() => {
    if (originalDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', originalDescriptor);
    } else {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    }
  });

  it('defaults to multi mode when localStorage is empty', async () => {
    expect(loadPreferencesSync().mode).toBe('multi');
    expect((await loadPreferences()).mode).toBe('multi');
  });

  it('persists chosen single mode in localStorage across reloads', async () => {
    const prefs = buildDefaultPreferences();
    prefs.mode = 'single';

    await savePreferences(prefs);

    const raw = globalThis.localStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw!).mode).toBe('single');
    expect(loadPreferencesSync().mode).toBe('single');
    expect((await loadPreferences()).mode).toBe('single');
  });

  it('persists switching back to multi mode and preserves empty activePresetId', async () => {
    const prefs = buildDefaultPreferences();
    prefs.mode = 'single';
    prefs.activePresetId = '';
    await savePreferences(prefs);

    expect(loadPreferencesSync().activePresetId).toBe('');

    prefs.mode = 'multi';
    await savePreferences(prefs);

    expect(loadPreferencesSync().mode).toBe('multi');
    expect((await loadPreferences()).mode).toBe('multi');
    expect((await loadPreferences()).activePresetId).toBe('');
  });

  it('defaults syncUrl to true and persists disabling it across reloads', async () => {
    expect(loadPreferencesSync().syncUrl).toBe(true);
    expect((await loadPreferences()).syncUrl).toBe(true);

    const prefs = buildDefaultPreferences();
    prefs.syncUrl = false;
    await savePreferences(prefs);

    expect(loadPreferencesSync().syncUrl).toBe(false);
    expect((await loadPreferences()).syncUrl).toBe(false);
  });

  it('persists per-device inputMode and strips invalid values', async () => {
    const prefs = buildDefaultPreferences();
    prefs.singleDevice = { ...prefs.singleDevice, inputMode: 'mouse' };
    prefs.multiDevices = [
      { ...prefs.multiDevices[0], inputMode: 'mouse' },
      { ...prefs.multiDevices[1], inputMode: 'touch' },
    ];

    await savePreferences(prefs);

    const loaded = await loadPreferences();
    expect(loaded.singleDevice.inputMode).toBe('mouse');
    expect(loaded.multiDevices[0].inputMode).toBe('mouse');
    expect(loaded.multiDevices[1].inputMode).toBe('touch');

    // Simulate corrupted/invalid inputMode persisted in storage
    const corrupted = JSON.parse(globalThis.localStorage.getItem(STORAGE_KEY)!);
    corrupted.singleDevice.inputMode = 'stylus';
    corrupted.multiDevices[0].inputMode = 123;
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(corrupted));

    const sanitized = loadPreferencesSync();
    expect(sanitized.singleDevice.inputMode).toBeUndefined();
    expect(sanitized.multiDevices[0].inputMode).toBeUndefined();
    expect(sanitized.multiDevices[1].inputMode).toBe('touch');
  });
});
