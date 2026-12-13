import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Globe } from 'lucide-react';
import {
  type ActiveDevice,
  type DeviceSpec,
  findDeviceSpec,
  getEffectiveDimensions,
  getTotalVisualSize,
} from '../../shared/devices';
import type { WorkspaceMode, ZoomMode } from '../../shared/storage';
import { clampZoom, computeFitScale } from '../../shared/viewport';
import { DeviceCard, type FallbackSync, type ForcedNavigation } from './DeviceCard';

interface CanvasProps {
  url: string;
  forcedNav: ForcedNavigation;
  fallbackSync: FallbackSync;
  dnrReady: boolean;
  mode: WorkspaceMode;
  devices: ActiveDevice[];
  customDevices: DeviceSpec[];
  showFrames: boolean;
  zoomMode: ZoomMode;
  manualZoom: number;
  globalReloadKey: number;
  onFitScaleChange: (scale: number) => void;
  onQuickLaunchUrl: (rawUrl: string) => void;
  onRegisterIframe: (instanceId: string, iframe: HTMLIFrameElement | null) => void;
  onToggleInputMode: (instanceId: string) => void;
  onRotateDevice: (instanceId: string) => void;
  onResizeDevice: (instanceId: string, width: number, height: number) => void;
  onRemoveDevice: (instanceId: string) => void;
}

const STARTER_URLS = [
  'http://localhost:3000',
  'http://localhost:5173',
  'http://localhost:8080',
  'https://example.com',
];

export function Canvas({
  url,
  forcedNav,
  fallbackSync,
  dnrReady,
  mode,
  devices,
  customDevices,
  showFrames,
  zoomMode,
  manualZoom,
  globalReloadKey,
  onFitScaleChange,
  onQuickLaunchUrl,
  onRegisterIframe,
  onToggleInputMode,
  onRotateDevice,
  onResizeDevice,
  onRemoveDevice,
}: CanvasProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ width: 1280, height: 760 });
  const [emptyDraft, setEmptyDraft] = useState('');

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const update = () => {
      setStageSize({ width: el.clientWidth, height: el.clientHeight });
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const resolvedDevices = useMemo(() => {
    return devices
      .map((active) => {
        const spec = findDeviceSpec(active.deviceId, customDevices);
        if (!spec) return null;
        const dims = getEffectiveDimensions(spec, active);
        const visual = getTotalVisualSize(dims, spec.frameStyle, showFrames);
        return { active, spec, visual };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }, [devices, customDevices, showFrames]);

  const fitScale = useMemo(() => {
    return computeFitScale(
      resolvedDevices.map((item) => item.visual),
      stageSize
    );
  }, [resolvedDevices, stageSize]);

  useEffect(() => {
    onFitScaleChange(fitScale);
  }, [fitScale, onFitScaleChange]);

  const activeScale = zoomMode === 'fit' ? fitScale : clampZoom(manualZoom);

  const handleEmptySubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!emptyDraft.trim()) return;
    onQuickLaunchUrl(emptyDraft);
  };

  if (!url) {
    return (
      <main
        ref={stageRef}
        className="mg-dot-grid flex flex-1 items-center justify-center overflow-auto p-6"
      >
        <div
          className="mg-popover w-full max-w-[440px] rounded-2xl border p-6"
          style={{ borderColor: 'var(--mg-border-strong)' }}
        >
          <div className="mb-4 flex items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl"
              style={{
                background: 'var(--mg-accent-soft)',
                color: 'var(--mg-accent)',
              }}
            >
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h1
                className="text-[15px] font-semibold tracking-[-0.015em]"
                style={{ color: 'var(--mg-ink)' }}
              >
                Open a site in ModeGrid
              </h1>
              <p className="text-[12.5px]" style={{ color: 'var(--mg-ink-muted)' }}>
                Preview localhost or any URL side-by-side across devices.
              </p>
            </div>
          </div>

          <form onSubmit={handleEmptySubmit} className="mb-4 flex gap-2">
            <input
              type="text"
              value={emptyDraft}
              onChange={(e) => setEmptyDraft(e.target.value)}
              placeholder="localhost:3000 or https://..."
              autoFocus
              className="mg-mono flex-1 rounded-xl border px-3 py-2 text-[13px] outline-none focus:border-[var(--mg-accent)]"
              style={{
                background: 'var(--mg-surface)',
                borderColor: 'var(--mg-border-strong)',
                color: 'var(--mg-ink)',
              }}
            />
            <button
              type="submit"
              className="flex items-center gap-1 rounded-xl px-3.5 py-2 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90"
              style={{ background: 'var(--mg-accent)' }}
            >
              <span>Open</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {STARTER_URLS.map((starter) => (
              <button
                key={starter}
                type="button"
                onClick={() => onQuickLaunchUrl(starter)}
                className="mg-mono rounded-lg border px-2.5 py-1 text-[11px] transition-colors hover:bg-[var(--mg-surface-hover)]"
                style={{
                  background: 'var(--mg-surface-muted)',
                  borderColor: 'var(--mg-border)',
                  color: 'var(--mg-ink-secondary)',
                }}
              >
                {starter.replace(/^https?:\/\//, '')}
              </button>
            ))}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main
      ref={stageRef}
      className="mg-dot-grid mg-scrollbar flex-1 overflow-auto px-7 py-3"
    >
      {dnrReady && (
        <div className="mx-auto flex w-max min-w-full min-h-full items-center justify-center">
          <div className="flex items-start gap-7">
            {resolvedDevices.map((entry) => (
              <DeviceCard
                key={entry.active.instanceId}
                activeDevice={entry.active}
                spec={entry.spec}
                url={url}
                forcedNav={forcedNav}
                fallbackSync={fallbackSync}
                scale={activeScale}
                showFrames={showFrames}
                canRemove={mode === 'multi' && resolvedDevices.length > 1}
                globalReloadKey={globalReloadKey}
                onRegisterIframe={onRegisterIframe}
                onToggleInputMode={() => onToggleInputMode(entry.active.instanceId)}
                onRotate={() => onRotateDevice(entry.active.instanceId)}
                onResize={(width, height) =>
                  onResizeDevice(entry.active.instanceId, width, height)
                }
                onRemove={() => onRemoveDevice(entry.active.instanceId)}
              />
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
