import {
  type ActiveDevice,
  type DeviceSpec,
  PRESETS,
  createActiveDevice,
} from './devices';

export type WorkspaceMode = 'single' | 'multi';
export type ThemeMode = 'system' | 'light' | 'dark';
export type ZoomMode = 'fit' | 'manual';

export interface WorkspacePreferences {
  mode: WorkspaceMode;
  activePresetId: string;
  multiDevices: ActiveDevice[];
  singleDevice: ActiveDevice;
  showFrames: boolean;
  theme: ThemeMode;
  zoomMode: ZoomMode;
  manualZoom: number;
  customDevices: DeviceSpec[];
  lastUrl: string;
  syncUrl: boolean;
}

export const STORAGE_KEY = 'modegrid:preferences:v1';

export function buildDefaultPreferences(): WorkspacePreferences {
  const defaultPreset = PRESETS[0];
  return {
    mode: 'multi',
    activePresetId: defaultPreset.id,
    multiDevices: defaultPreset.deviceIds.map((id) => createActiveDevice(id)),
    singleDevice: createActiveDevice('iphone-16-pro'),
    showFrames: true,
    theme: 'system',
    zoomMode: 'fit',
    manualZoom: 0.75,
    customDevices: [],
    lastUrl: '',
    syncUrl: true,
  };
}

function sanitizeActiveDevice(device: ActiveDevice): ActiveDevice {
  if (device.inputMode === 'touch' || device.inputMode === 'mouse') {
    return device;
  }
  const clean: ActiveDevice = { ...device };
  delete clean.inputMode;
  return clean;
}

function mergePreferences(raw: Partial<WorkspacePreferences> | undefined): WorkspacePreferences {
  const defaults = buildDefaultPreferences();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  return {
    mode: raw.mode === 'single' || raw.mode === 'multi' ? raw.mode : defaults.mode,
    activePresetId:
      typeof raw.activePresetId === 'string' ? raw.activePresetId : defaults.activePresetId,
    multiDevices:
      Array.isArray(raw.multiDevices) && raw.multiDevices.length > 0
        ? raw.multiDevices.map(sanitizeActiveDevice)
        : defaults.multiDevices,
    singleDevice:
      raw.singleDevice && typeof raw.singleDevice.deviceId === 'string'
        ? sanitizeActiveDevice(raw.singleDevice)
        : defaults.singleDevice,
    showFrames: typeof raw.showFrames === 'boolean' ? raw.showFrames : defaults.showFrames,
    theme:
      raw.theme === 'system' || raw.theme === 'light' || raw.theme === 'dark'
        ? raw.theme
        : defaults.theme,
    zoomMode: raw.zoomMode === 'fit' || raw.zoomMode === 'manual' ? raw.zoomMode : defaults.zoomMode,
    manualZoom:
      typeof raw.manualZoom === 'number' && Number.isFinite(raw.manualZoom)
        ? raw.manualZoom
        : defaults.manualZoom,
    customDevices: Array.isArray(raw.customDevices) ? raw.customDevices : defaults.customDevices,
    lastUrl: typeof raw.lastUrl === 'string' ? raw.lastUrl : defaults.lastUrl,
    syncUrl: typeof raw.syncUrl === 'boolean' ? raw.syncUrl : defaults.syncUrl,
  };
}

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

function getLocalStorage(): Storage | null {
  try {
    return typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

function readFromLocalStorage(): WorkspacePreferences | null {
  const storage = getLocalStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return mergePreferences(JSON.parse(raw) as Partial<WorkspacePreferences>);
  } catch {
    return null;
  }
}

function writeToLocalStorage(prefs: WorkspacePreferences): void {
  const storage = getLocalStorage();
  if (!storage) return;

  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore localStorage quota/private-mode errors.
  }
}

export function loadPreferencesSync(): WorkspacePreferences {
  return readFromLocalStorage() ?? buildDefaultPreferences();
}

export async function loadPreferences(): Promise<WorkspacePreferences> {
  const fromLocal = readFromLocalStorage();
  if (fromLocal) {
    return fromLocal;
  }

  if (hasChromeStorage()) {
    try {
      const result = await chrome.storage.local.get(STORAGE_KEY);
      const raw = result?.[STORAGE_KEY] as Partial<WorkspacePreferences> | undefined;
      if (raw && typeof raw === 'object') {
        const merged = mergePreferences(raw);
        writeToLocalStorage(merged);
        return merged;
      }
    } catch {
      return buildDefaultPreferences();
    }
  }

  return buildDefaultPreferences();
}

export async function savePreferences(prefs: WorkspacePreferences): Promise<void> {
  writeToLocalStorage(prefs);

  if (hasChromeStorage()) {
    try {
      await chrome.storage.local.set({ [STORAGE_KEY]: prefs });
    } catch {
      // Ignore transient storage errors in extension context.
    }
  }
}
