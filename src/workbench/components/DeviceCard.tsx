import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { MousePointer2, Pointer, RefreshCw, RotateCcw, X } from 'lucide-react';
import {
  type ActiveDevice,
  type DeviceSpec,
  getEffectiveDimensions,
  getEffectiveInputMode,
  getTotalVisualSize,
} from '../../shared/devices';
import { buildFrameName } from '../../shared/input-mode';
import { DeviceFrame } from './DeviceFrame';

export interface ForcedNavigation {
  url: string;
  version: number;
}

export interface FallbackSync {
  url: string;
  targetInstanceIds: string[];
  version: number;
}

interface DeviceCardProps {
  activeDevice: ActiveDevice;
  spec: DeviceSpec;
  url: string;
  forcedNav: ForcedNavigation;
  fallbackSync: FallbackSync;
  scale: number;
  showFrames: boolean;
  canRemove: boolean;
  globalReloadKey: number;
  onRegisterIframe: (instanceId: string, iframe: HTMLIFrameElement | null) => void;
  onToggleInputMode: () => void;
  onRotate: () => void;
  onResize: (width: number, height: number) => void;
  onRemove: () => void;
}

const MIN_VIEWPORT = 200;
const MAX_VIEWPORT = 3840;

function clampDimension(raw: string, fallback: number): number {
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(MAX_VIEWPORT, Math.max(MIN_VIEWPORT, parsed));
}

export function DeviceCard({
  activeDevice,
  spec,
  url,
  forcedNav,
  fallbackSync,
  scale,
  showFrames,
  canRemove,
  globalReloadKey,
  onRegisterIframe,
  onToggleInputMode,
  onRotate,
  onResize,
  onRemove,
}: DeviceCardProps) {
  const dims = getEffectiveDimensions(spec, activeDevice);
  const inputMode = getEffectiveInputMode(spec, activeDevice);
  const visualSize = getTotalVisualSize(dims, spec.frameStyle, showFrames);

  const [cardNav, setCardNav] = useState(() => ({
    src: url,
    forcedVersion: forcedNav.version,
    fallbackVersion: fallbackSync.version,
    reloadCount: 0,
  }));

  if (forcedNav.version !== cardNav.forcedVersion) {
    setCardNav((prev) => ({
      ...prev,
      src: forcedNav.url,
      forcedVersion: forcedNav.version,
    }));
  } else if (fallbackSync.version !== cardNav.fallbackVersion) {
    const shouldNavigate = fallbackSync.targetInstanceIds.includes(activeDevice.instanceId);
    setCardNav((prev) => ({
      ...prev,
      src: shouldNavigate ? fallbackSync.url : prev.src,
      fallbackVersion: fallbackSync.version,
      reloadCount: shouldNavigate ? prev.reloadCount + 1 : prev.reloadCount,
    }));
  }

  const [isSpinning, setIsSpinning] = useState(false);
  const [isEditingSize, setIsEditingSize] = useState(false);
  const [draftW, setDraftW] = useState(String(dims.width));
  const [draftH, setDraftH] = useState(String(dims.height));

  useEffect(() => {
    setDraftW(String(dims.width));
    setDraftH(String(dims.height));
  }, [dims.width, dims.height]);

  const handleLocalReload = () => {
    setCardNav((prev) => ({
      ...prev,
      src: url,
      reloadCount: prev.reloadCount + 1,
    }));
    setIsSpinning(true);
    window.setTimeout(() => setIsSpinning(false), 450);
  };

  const commitSize = (e?: FormEvent) => {
    e?.preventDefault();
    const nextW = clampDimension(draftW, dims.width);
    const nextH = clampDimension(draftH, dims.height);
    if (activeDevice.rotated) {
      onResize(nextH, nextW);
    } else {
      onResize(nextW, nextH);
    }
    setIsEditingSize(false);
  };

  const scaledWidth = Math.max(1, Math.round(visualSize.width * scale));
  const scaledHeight = Math.max(1, Math.round(visualSize.height * scale));
  const iframeKey = `${activeDevice.instanceId}-${forcedNav.version}-${globalReloadKey}-${cardNav.reloadCount}`;

  const iframeRef = useCallback(
    (el: HTMLIFrameElement | null) => {
      onRegisterIframe(activeDevice.instanceId, el);
    },
    [activeDevice.instanceId, onRegisterIframe]
  );

  return (
    <div className="group flex shrink-0 flex-col items-center">
      {/* Crisp 1:1 device header bar */}
      <div
        className="mb-1.5 flex items-center justify-between gap-2 px-1"
        style={{ width: Math.max(scaledWidth, 236), maxWidth: Math.max(scaledWidth, 280) }}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className="truncate text-[12px] font-medium tracking-[-0.01em]"
            style={{ color: 'var(--mg-ink)' }}
            title={spec.name}
          >
            {spec.name}
          </span>

          {isEditingSize ? (
            <form onSubmit={commitSize} className="flex items-center gap-1">
              <input
                type="number"
                min={MIN_VIEWPORT}
                max={MAX_VIEWPORT}
                value={draftW}
                onChange={(e) => setDraftW(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setIsEditingSize(false)}
                autoFocus
                aria-label="Viewport width"
                className="mg-mono w-12 rounded-md px-1 py-0.5 text-center text-[11px] outline-none"
                style={{
                  background: 'var(--mg-surface)',
                  color: 'var(--mg-ink)',
                  border: '1px solid var(--mg-accent)',
                }}
              />
              <span className="text-[10px]" style={{ color: 'var(--mg-ink-muted)' }}>
                ×
              </span>
              <input
                type="number"
                min={MIN_VIEWPORT}
                max={MAX_VIEWPORT}
                value={draftH}
                onChange={(e) => setDraftH(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setIsEditingSize(false)}
                onBlur={() => commitSize()}
                aria-label="Viewport height"
                className="mg-mono w-12 rounded-md px-1 py-0.5 text-center text-[11px] outline-none"
                style={{
                  background: 'var(--mg-surface)',
                  color: 'var(--mg-ink)',
                  border: '1px solid var(--mg-border-strong)',
                }}
              />
              <button type="submit" className="sr-only">
                Apply
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setIsEditingSize(true)}
              title="Click to edit dimensions"
              className="mg-mono shrink-0 rounded-md px-1.5 py-0.5 text-[11px] transition-colors"
              style={{
                color: 'var(--mg-ink-muted)',
                background: 'var(--mg-surface-muted)',
              }}
            >
              {dims.width}×{dims.height}
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5 opacity-75 transition-opacity group-hover:opacity-100">
          <button
            type="button"
            onClick={onToggleInputMode}
            aria-pressed={inputMode === 'touch'}
            aria-label={
              inputMode === 'touch'
                ? `Switch ${spec.name} to mouse mode`
                : `Switch ${spec.name} to touch emulation`
            }
            title={
              inputMode === 'touch'
                ? 'Touch emulation (tap, drag & long-press) — click for mouse'
                : 'Mouse mode — click for touch emulation (tap, drag & long-press)'
            }
            className="flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-[var(--mg-surface-hover)]"
            style={{
              background: inputMode === 'touch' ? 'var(--mg-accent-soft)' : 'transparent',
              color: inputMode === 'touch' ? 'var(--mg-accent)' : 'var(--mg-ink-muted)',
            }}
          >
            {inputMode === 'touch' ? (
              <Pointer className="h-3.5 w-3.5" />
            ) : (
              <MousePointer2 className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onRotate}
            title={activeDevice.rotated ? 'Rotate back to portrait' : 'Rotate orientation'}
            className="flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-[var(--mg-surface-hover)]"
            style={{
              color: activeDevice.rotated ? 'var(--mg-accent)' : 'var(--mg-ink-muted)',
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleLocalReload}
            title="Reload this device"
            className="flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-[var(--mg-surface-hover)]"
            style={{ color: 'var(--mg-ink-muted)' }}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 transition-transform duration-300 ${
                isSpinning ? 'rotate-180' : ''
              }`}
            />
          </button>

          {canRemove && (
            <button
              type="button"
              onClick={onRemove}
              title="Remove device"
              className="flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-[var(--mg-surface-hover)]"
              style={{ color: 'var(--mg-ink-muted)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Exact visual bounding box for clean layout without phantom overflow */}
      <div
        className="relative shrink-0"
        style={{
          width: scaledWidth,
          height: scaledHeight,
        }}
      >
        <div
          style={{
            width: visualSize.width,
            height: visualSize.height,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        >
          <DeviceFrame
            frameStyle={spec.frameStyle}
            showFrames={showFrames}
            width={dims.width}
            height={dims.height}
          >
            <iframe
              key={iframeKey}
              ref={iframeRef}
              name={buildFrameName(activeDevice.instanceId, inputMode)}
              src={cardNav.src}
              title={`${spec.name} (${dims.width}×${dims.height})`}
              allow="clipboard-read; clipboard-write; fullscreen"
              style={{
                width: dims.width,
                height: dims.height,
                border: 0,
                display: 'block',
                background: '#ffffff',
              }}
            />
          </DeviceFrame>
        </div>
      </div>
    </div>
  );
}
