import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  type ActiveDevice,
  type DeviceSpec,
  type InputMode,
  PRESETS,
  createActiveDevice,
  findDeviceSpec,
  getEffectiveInputMode,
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
import {
  extractWorkbenchTabName,
  formatDocumentTitle,
  sanitizeTabName,
} from '../shared/tab-title';
import { isSimulatableUrl, normalizeUrl } from '../shared/url';
import { FrameUrlSyncCoordinator } from '../shared/url-sync';
import { clampZoom } from '../shared/viewport';
import { Canvas } from './components/Canvas';
import type { FallbackSync, ForcedNavigation } from './components/DeviceCard';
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

function syncBrowserQueryTabName(nextName: string): void {
  try {
    const current = new URL(window.location.href);
    const cleaned = sanitizeTabName(nextName);
    if (cleaned) {
      current.searchParams.set('name', cleaned);
    } else {
      current.searchParams.delete('name');
    }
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
  const [customTabName, setCustomTabName] = useState(() =>
    extractWorkbenchTabName(window.location.href)
  );
  const [pageTitle, setPageTitle] = useState('');
  const [forcedNav, setForcedNav] = useState<ForcedNavigation>({ url: '', version: 0 });
  const [fallbackSync, setFallbackSync] = useState<FallbackSync>({
    url: '',
    targetInstanceIds: [],
    version: 0,
  });
  const [globalReloadKey, setGlobalReloadKey] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [fitScale, setFitScale] = useState(1);
  const [systemDark, setSystemDark] = useState(resolveSystemDark);

  const urlInputRef = useRef<HTMLInputElement>(null);
  const syncCoordinatorRef = useRef(new FrameUrlSyncCoordinator());
  const iframeMapRef = useRef(new Map<string, HTMLIFrameElement>());
  const readyIframesRef = useRef(new Set<string>());
  const syncUrlRef = useRef(prefs.syncUrl);
  const activeDeviceIdsRef = useRef<string[]>([]);
  const pageTitleRef = useRef(pageTitle);
  const deviceInputModesRef = useRef(new Map<string, InputMode>());

  // Sync the browser tab title with custom tab name, active page title, or host fallback.
  useEffect(() => {
    document.title = formatDocumentTitle({
      customTabName,
      pageTitle,
      activeUrl: url,
    });
  }, [customTabName, pageTitle, url]);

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

      syncCoordinatorRef.current.setCanonicalUrl(initialUrl);
      setPrefs(nextPrefs);
      setUrl(initialUrl);
      setDraftUrl(initialUrl);
      setForcedNav({ url: initialUrl, version: 1 });
      setPrefsLoaded(true);
      setDnrReady(true);
    }

    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  // Listen for direct URL and title updates reported via postMessage from active device iframes.
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: unknown;
        url?: unknown;
        title?: unknown;
      } | null;
      if (!data || typeof data.type !== 'string') return;

      let sourceId = '';
      for (const [id, iframe] of iframeMapRef.current) {
        if (iframe.contentWindow === event.source) {
          sourceId = id;
          break;
        }
      }
      if (!sourceId) return;

      readyIframesRef.current.add(sourceId);

      if (data.type === 'MODEGRID_FRAME_TITLE' && typeof data.title === 'string') {
        const cleanedTitle = sanitizeTabName(data.title);
        if (
          sourceId === activeDeviceIdsRef.current[0] ||
          syncUrlRef.current ||
          !pageTitleRef.current
        ) {
          setPageTitle(cleanedTitle);
        }
        return;
      }

      if (data.type !== 'MODEGRID_FRAME_URL' || typeof data.url !== 'string') return;
      const nextUrl = data.url;
      if (!isSimulatableUrl(nextUrl)) return;

      const modeForFrame = deviceInputModesRef.current.get(sourceId);
      const sourceIframe = iframeMapRef.current.get(sourceId);
      if (modeForFrame && sourceIframe?.contentWindow) {
        try {
          sourceIframe.contentWindow.postMessage(
            { type: 'MODEGRID_SET_INPUT_MODE', inputMode: modeForFrame },
            '*'
          );
        } catch {
          // Ignore postMessage failures during iframe teardown.
        }
      }

      if (!syncUrlRef.current) return;

      const decision = syncCoordinatorRef.current.evaluateNavigation({
        sourceId,
        url: nextUrl,
        activeIds: activeDeviceIdsRef.current,
      });
      if (!decision.shouldSync) return;

      setUrl(nextUrl);
      if (document.activeElement !== urlInputRef.current) {
        setDraftUrl(nextUrl);
      }
      syncBrowserQueryUrl(nextUrl);
      setPrefs((prev) => (prev.lastUrl === nextUrl ? prev : { ...prev, lastUrl: nextUrl }));

      const fallbackTargetIds: string[] = [];
      for (const siblingId of decision.siblingIds) {
        const siblingIframe = iframeMapRef.current.get(siblingId);
        if (siblingIframe?.contentWindow && readyIframesRef.current.has(siblingId)) {
          try {
            siblingIframe.contentWindow.postMessage(
              { type: 'MODEGRID_NAVIGATE', url: nextUrl },
              '*'
            );
            continue;
          } catch {
            // Fall back to updating the iframe src below.
          }
        }
        fallbackTargetIds.push(siblingId);
      }

      if (fallbackTargetIds.length > 0) {
        setFallbackSync((prev) => ({
          url: nextUrl,
          targetInstanceIds: fallbackTargetIds,
          version: prev.version + 1,
        }));
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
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

  const handleRegisterIframe = useCallback(
    (instanceId: string, iframe: HTMLIFrameElement | null) => {
      if (iframe) {
        iframeMapRef.current.set(instanceId, iframe);
      } else {
        iframeMapRef.current.delete(instanceId);
        readyIframesRef.current.delete(instanceId);
        syncCoordinatorRef.current.removeDevice(instanceId);
      }
    },
    []
  );

  const navigateToUrl = useCallback(
    (rawInput: string) => {
      const normalized = normalizeUrl(rawInput);
      if (!isSimulatableUrl(normalized)) return;

      readyIframesRef.current.clear();
      syncCoordinatorRef.current.setCanonicalUrl(normalized);
      setPageTitle('');
      setUrl(normalized);
      setDraftUrl(normalized);
      setForcedNav((prev) => ({ url: normalized, version: prev.version + 1 }));
      syncBrowserQueryUrl(normalized);
      updatePrefs((prev) => ({ ...prev, lastUrl: normalized }));
    },
    [updatePrefs]
  );

  const handleCustomTabNameChange = useCallback((nextRaw: string) => {
    const sanitized = sanitizeTabName(nextRaw);
    setCustomTabName(sanitized);
    syncBrowserQueryTabName(sanitized);
  }, []);

  const handleReloadAll = useCallback(() => {
    readyIframesRef.current.clear();
    syncCoordinatorRef.current.setCanonicalUrl(url);
    setForcedNav((prev) => ({ url, version: prev.version + 1 }));
    setGlobalReloadKey((prev) => prev + 1);
  }, [url]);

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

  const handleToggleSyncUrl = useCallback(() => {
    const nextEnabled = !prefs.syncUrl;
    if (nextEnabled) {
      syncCoordinatorRef.current.reset();
    }
    updatePrefs((prev) => ({ ...prev, syncUrl: nextEnabled }));
  }, [prefs.syncUrl, updatePrefs]);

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

  const handleToggleInputMode = useCallback(
    (instanceId: string) => {
      const allCandidates = [prefs.singleDevice, ...prefs.multiDevices];
      const target = allCandidates.find((item) => item.instanceId === instanceId);
      if (!target) return;

      const spec = findDeviceSpec(target.deviceId, prefs.customDevices);
      if (!spec) return;

      const currentMode = getEffectiveInputMode(spec, target);
      const nextMode: InputMode = currentMode === 'touch' ? 'mouse' : 'touch';

      const applyMode = (item: ActiveDevice): ActiveDevice =>
        item.instanceId === instanceId ? { ...item, inputMode: nextMode } : item;

      updatePrefs((prev) => ({
        ...prev,
        singleDevice: applyMode(prev.singleDevice),
        multiDevices: prev.multiDevices.map(applyMode),
      }));

      const iframe = iframeMapRef.current.get(instanceId);
      if (iframe?.contentWindow) {
        try {
          iframe.contentWindow.postMessage(
            { type: 'MODEGRID_SET_INPUT_MODE', inputMode: nextMode },
            '*'
          );
        } catch {
          // Ignore postMessage failures during iframe teardown.
        }
      }
    },
    [prefs.customDevices, prefs.multiDevices, prefs.singleDevice, updatePrefs]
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
  syncUrlRef.current = prefs.syncUrl;
  activeDeviceIdsRef.current = activeDevices.map((d) => d.instanceId);
  pageTitleRef.current = pageTitle;

  const nextInputModeMap = new Map<string, InputMode>();
  for (const active of activeDevices) {
    const spec = findDeviceSpec(active.deviceId, prefs.customDevices);
    if (spec) {
      nextInputModeMap.set(active.instanceId, getEffectiveInputMode(spec, active));
    }
  }
  deviceInputModesRef.current = nextInputModeMap;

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
        customTabName={customTabName}
        pageTitle={pageTitle}
        syncUrl={prefs.syncUrl}
        showFrames={prefs.showFrames}
        theme={prefs.theme}
        zoomMode={prefs.zoomMode}
        effectiveScale={effectiveScale}
        urlInputRef={urlInputRef}
        onModeChange={handleModeChange}
        onSelectPreset={handleSelectPreset}
        onDraftUrlChange={setDraftUrl}
        onSubmitUrl={handleSubmitUrl}
        onReloadAll={handleReloadAll}
        onExitToPage={handleExitToPage}
        onCustomTabNameChange={handleCustomTabNameChange}
        onToggleSyncUrl={handleToggleSyncUrl}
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
        forcedNav={forcedNav}
        fallbackSync={fallbackSync}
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
        onRegisterIframe={handleRegisterIframe}
        onToggleInputMode={handleToggleInputMode}
        onRotateDevice={handleRotateDevice}
        onResizeDevice={handleResizeDevice}
        onRemoveDevice={handleRemoveDevice}
      />
    </div>
  );
}
