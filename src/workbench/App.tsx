import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  type ActiveDevice,
  type DeviceSpec,
  PRESETS,
  createActiveDevice,
} from '../shared/devices';
import type { RuntimeMessage } from '../shared/messages';
import {
  type ThemeMode,
  type WorkspaceMode,
  type WorkspacePreferences,
  loadPreferences,
  loadPreferencesSync,
  savePreferences,
} from '../shared/storage';
import { isSimulatableUrl, normalizeUrl } from '../shared/url';
import { clampZoom } from '../shared/viewport';
import { Canvas } from './components/Canvas';
import { DevicePicker } from './components/DevicePicker';
import { Toolbar } from './components/Toolbar';

function resolveSystemDark(): boolean {
  return typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function registerTabWithServiceWorker(): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };

    const timer = window.setTimeout(finish, 250);
    try {
      const msg: RuntimeMessage = { type: 'MODEGRID_REGISTER_TAB' };
      chrome.runtime.sendMessage(msg, () => {
        void chrome.runtime.lastError;
        window.clearTimeout(timer);
        finish();
      });
    } catch {
      window.clearTimeout(timer);
      finish();
    }
  });
}

function syncBrowserQueryUrl(nextUrl: string): void {
  try {
    const current = new URL(window.location.href);
    if (isSimulatableUrl(nextUrl)) {
      current.searchParams.set('url', nextUrl);
    } else {
      current.searchParams.delete('url');
    }
    current.searchParams.delete('mode');
    window.history.replaceState(null, '', current.toString());
  } catch {
    // Ignore history errors in restricted contexts.
  }
}

export default function App() {
  const [prefs, setPrefs] = useState<WorkspacePreferences>(() => loadPreferencesSync());
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [dnrReady, setDnrReady] = useState(false);

  const [url, setUrl] = useState('');
  const [draftUrl, setDraftUrl] = useState('');
  const [globalReloadKey, setGlobalReloadKey] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [fitScale, setFitScale] = useState(1);
  const [systemDark, setSystemDark] = useState(resolveSystemDark);

  const urlInputRef = useRef<HTMLInputElement>(null);

  // Track OS dark mode changes when theme === 'system'.
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);

  // Initialize preferences, query params (?url=, ?mode=multi), and tab-scoped DNR rules.
  useEffect(() => {
    let cancelled = false;

    async function init() {
      const [loadedPrefs] = await Promise.all([
        loadPreferences(),
        registerTabWithServiceWorker(),
      ]);
      if (cancelled) return;

      const searchParams = new URLSearchParams(window.location.search);
      const queryUrl = searchParams.get('url');
      const queryMode = searchParams.get('mode');

      const nextPrefs: WorkspacePreferences = { ...loadedPrefs };
      if (queryMode === 'single' || queryMode === 'multi') {
        nextPrefs.mode = queryMode;
        const activePreset = PRESETS.find((p) => p.id === nextPrefs.activePresetId);
        if (activePreset && activePreset.mode !== queryMode) {
          nextPrefs.activePresetId = '';
        }
        if (queryMode === 'multi' && nextPrefs.multiDevices.length === 0) {
          nextPrefs.multiDevices = PRESETS[0].deviceIds.map((id) => createActiveDevice(id));
          nextPrefs.activePresetId = PRESETS[0].id;
        }
      }

      const candidateUrl = queryUrl ? normalizeUrl(queryUrl) : loadedPrefs.lastUrl;
      const initialUrl = isSimulatableUrl(candidateUrl) ? candidateUrl : '';
      if (initialUrl) {
        nextPrefs.lastUrl = initialUrl;
        syncBrowserQueryUrl(initialUrl);
      }

      setPrefs(nextPrefs);
      setUrl(initialUrl);
      setDraftUrl(initialUrl);
      setPrefsLoaded(true);
      setDnrReady(true);
    }

    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist workspace preferences once initial hydration is finished.
  useEffect(() => {
    if (!prefsLoaded) return;
    void savePreferences(prefs);
  }, [prefs, prefsLoaded]);

  const updatePrefs = useCallback(
    (updater: (prev: WorkspacePreferences) => WorkspacePreferences) => {
      setPrefs((prev) => updater(prev));
    },
    []
  );

  const navigateToUrl = useCallback(
    (rawInput: string) => {
      const normalized = normalizeUrl(rawInput);
      if (!isSimulatableUrl(normalized)) return;

      setUrl(normalized);
      setDraftUrl(normalized);
      syncBrowserQueryUrl(normalized);
      updatePrefs((prev) => ({ ...prev, lastUrl: normalized }));
    },
    [updatePrefs]
  );

  const handleSubmitUrl = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      navigateToUrl(draftUrl);
      urlInputRef.current?.blur();
    },
    [draftUrl, navigateToUrl]
  );

  const handleExitToPage = useCallback(() => {
    if (!isSimulatableUrl(url)) return;

    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      const msg: RuntimeMessage = { type: 'MODEGRID_EXIT_TO_URL', url };
      chrome.runtime.sendMessage(msg, () => {
        if (chrome.runtime.lastError) {
          window.location.href = url;
        }
      });
      return;
    }

    window.location.href = url;
  }, [url]);

  const handleModeChange = useCallback(
    (nextMode: WorkspaceMode) => {
      updatePrefs((prev) => ({ ...prev, mode: nextMode }));
    },
    [updatePrefs]
  );

  const handleSelectPreset = useCallback(
    (presetId: string) => {
      const preset = PRESETS.find((item) => item.id === presetId);
      if (!preset) return;

      updatePrefs((prev) => {
        if (preset.mode === 'single') {
          return {
            ...prev,
            mode: 'single',
            activePresetId: preset.id,
            singleDevice: createActiveDevice(preset.deviceIds[0]),
          };
        }
        return {
          ...prev,
          mode: 'multi',
          activePresetId: preset.id,
          multiDevices: preset.deviceIds.map((id) => createActiveDevice(id)),
        };
      });
    },
    [updatePrefs]
  );

  const effectiveScale =
    prefs.zoomMode === 'fit' ? fitScale : clampZoom(prefs.manualZoom);

  const handleZoomFit = useCallback(() => {
    updatePrefs((prev) => ({ ...prev, zoomMode: 'fit' }));
  }, [updatePrefs]);

  const handleZoomStep = useCallback(
    (delta: number) => {
      updatePrefs((prev) => {
        const current = prev.zoomMode === 'fit' ? fitScale : prev.manualZoom;
        return {
          ...prev,
          zoomMode: 'manual',
          manualZoom: clampZoom(current + delta),
        };
      });
    },
    [fitScale, updatePrefs]
  );

  const handleZoomSet = useCallback(
    (nextZoom: number) => {
      updatePrefs((prev) => ({
        ...prev,
        zoomMode: 'manual',
        manualZoom: clampZoom(nextZoom),
      }));
    },
    [updatePrefs]
  );

  const handleCycleTheme = useCallback(() => {
    const order: ThemeMode[] = ['system', 'light', 'dark'];
    updatePrefs((prev) => {
      const next = order[(order.indexOf(prev.theme) + 1) % order.length];
      return { ...prev, theme: next };
    });
  }, [updatePrefs]);

  const handleToggleFrames = useCallback(() => {
    updatePrefs((prev) => ({ ...prev, showFrames: !prev.showFrames }));
  }, [updatePrefs]);

  const handleSelectDevice = useCallback(
    (deviceId: string) => {
      updatePrefs((prev) => {
        if (prev.mode === 'single') {
          return {
            ...prev,
            activePresetId: '',
            singleDevice: createActiveDevice(deviceId),
          };
        }
        return {
          ...prev,
          activePresetId: '',
          multiDevices: [...prev.multiDevices, createActiveDevice(deviceId)],
        };
      });
    },
    [updatePrefs]
  );

  const handleRotateDevice = useCallback(
    (instanceId: string) => {
      const toggle = (item: ActiveDevice): ActiveDevice =>
        item.instanceId === instanceId ? { ...item, rotated: !item.rotated } : item;

      updatePrefs((prev) => ({
        ...prev,
        singleDevice: toggle(prev.singleDevice),
        multiDevices: prev.multiDevices.map(toggle),
      }));
    },
    [updatePrefs]
  );

  const handleResizeDevice = useCallback(
    (instanceId: string, width: number, height: number) => {
      const resize = (item: ActiveDevice): ActiveDevice =>
        item.instanceId === instanceId
          ? { ...item, customWidth: width, customHeight: height }
          : item;

      updatePrefs((prev) => ({
        ...prev,
        activePresetId: '',
        singleDevice: resize(prev.singleDevice),
        multiDevices: prev.multiDevices.map(resize),
      }));
    },
    [updatePrefs]
  );

  const handleRemoveDevice = useCallback(
    (instanceId: string) => {
      updatePrefs((prev) => {
        if (prev.multiDevices.length <= 1) return prev;
        return {
          ...prev,
          activePresetId: '',
          multiDevices: prev.multiDevices.filter((item) => item.instanceId !== instanceId),
        };
      });
    },
    [updatePrefs]
  );

  const handleAddCustomDevice = useCallback(
    (spec: DeviceSpec) => {
      updatePrefs((prev) => ({
        ...prev,
        customDevices: [spec, ...prev.customDevices],
      }));
    },
    [updatePrefs]
  );

  const handleDeleteCustomDevice = useCallback(
    (deviceId: string) => {
      updatePrefs((prev) => ({
        ...prev,
        customDevices: prev.customDevices.filter((item) => item.id !== deviceId),
      }));
    },
    [updatePrefs]
  );

  // Global keyboard shortcuts (⌘L, ⌘K, ⌘0, ⌘+, ⌘-, Esc).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPickerOpen(false);
        return;
      }

      if (!(event.metaKey || event.ctrlKey)) return;

      const lower = event.key.toLowerCase();
      if (lower === 'l') {
        event.preventDefault();
        urlInputRef.current?.focus();
        urlInputRef.current?.select();
      } else if (lower === 'k') {
        event.preventDefault();
        setPickerOpen((prev) => !prev);
      } else if (event.key === '0') {
        event.preventDefault();
        handleZoomFit();
      } else if (event.key === '=' || event.key === '+') {
        event.preventDefault();
        handleZoomStep(0.1);
      } else if (event.key === '-') {
        event.preventDefault();
        handleZoomStep(-0.1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleZoomFit, handleZoomStep]);

  const resolvedDark = prefs.theme === 'dark' || (prefs.theme === 'system' && systemDark);
  const activeDevices = prefs.mode === 'single' ? [prefs.singleDevice] : prefs.multiDevices;

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden ${
        resolvedDark ? 'theme-dark' : 'theme-light'
      }`}
    >
      <Toolbar
        mode={prefs.mode}
        activePresetId={prefs.activePresetId}
        draftUrl={draftUrl}
        activeUrl={url}
        showFrames={prefs.showFrames}
        theme={prefs.theme}
        zoomMode={prefs.zoomMode}
        effectiveScale={effectiveScale}
        urlInputRef={urlInputRef}
        onModeChange={handleModeChange}
        onSelectPreset={handleSelectPreset}
        onDraftUrlChange={setDraftUrl}
        onSubmitUrl={handleSubmitUrl}
        onReloadAll={() => setGlobalReloadKey((prev) => prev + 1)}
        onExitToPage={handleExitToPage}
        onToggleFrames={handleToggleFrames}
        onZoomFit={handleZoomFit}
        onZoomStep={handleZoomStep}
        onZoomSet={handleZoomSet}
        onCycleTheme={handleCycleTheme}
        onTogglePicker={() => setPickerOpen((prev) => !prev)}
      />

      <DevicePicker
        open={pickerOpen}
        mode={prefs.mode}
        customDevices={prefs.customDevices}
        onClose={() => setPickerOpen(false)}
        onSelectDevice={handleSelectDevice}
        onAddCustomDevice={handleAddCustomDevice}
        onDeleteCustomDevice={handleDeleteCustomDevice}
      />

      <Canvas
        url={url}
        dnrReady={dnrReady}
        mode={prefs.mode}
        devices={activeDevices}
        customDevices={prefs.customDevices}
        showFrames={prefs.showFrames}
        zoomMode={prefs.zoomMode}
        manualZoom={prefs.manualZoom}
        globalReloadKey={globalReloadKey}
        onFitScaleChange={setFitScale}
        onQuickLaunchUrl={navigateToUrl}
        onRotateDevice={handleRotateDevice}
        onResizeDevice={handleResizeDevice}
        onRemoveDevice={handleRemoveDevice}
      />
    </div>
  );
}
