import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import {
  Check,
  ChevronDown,
  ExternalLink,
  Layers,
  Link2,
  Link2Off,
  Minus,
  Monitor,
  Moon,
  Plus,
  RotateCw,
  Smartphone,
  Sun,
  Tag,
} from 'lucide-react';
import { PRESETS } from '../../shared/devices';
import type { ThemeMode, WorkspaceMode, ZoomMode } from '../../shared/storage';
import { MAX_TAB_NAME_LENGTH, sanitizeTabName } from '../../shared/tab-title';
import { formatDisplayHost, isSimulatableUrl } from '../../shared/url';
import { parseZoomPercent } from '../../shared/viewport';

interface ToolbarProps {
  mode: WorkspaceMode;
  activePresetId: string;
  draftUrl: string;
  activeUrl: string;
  customTabName: string;
  pageTitle: string;
  syncUrl: boolean;
  showFrames: boolean;
  theme: ThemeMode;
  zoomMode: ZoomMode;
  effectiveScale: number;
  urlInputRef: RefObject<HTMLInputElement | null>;
  onModeChange: (mode: WorkspaceMode) => void;
  onSelectPreset: (presetId: string) => void;
  onDraftUrlChange: (value: string) => void;
  onSubmitUrl: (e: FormEvent) => void;
  onReloadAll: () => void;
  onExitToPage: () => void;
  onCustomTabNameChange: (name: string) => void;
  onToggleSyncUrl: () => void;
  onToggleFrames: () => void;
  onZoomFit: () => void;
  onZoomStep: (delta: number) => void;
  onZoomSet: (zoom: number) => void;
  onCycleTheme: () => void;
  onTogglePicker: () => void;
}

export function Toolbar({
  mode,
  activePresetId,
  draftUrl,
  activeUrl,
  customTabName,
  pageTitle,
  syncUrl,
  showFrames,
  theme,
  zoomMode,
  effectiveScale,
  urlInputRef,
  onModeChange,
  onSelectPreset,
  onDraftUrlChange,
  onSubmitUrl,
  onReloadAll,
  onExitToPage,
  onCustomTabNameChange,
  onToggleSyncUrl,
  onToggleFrames,
  onZoomFit,
  onZoomStep,
  onZoomSet,
  onCycleTheme,
  onTogglePicker,
}: ToolbarProps) {
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const [tabNameMenuOpen, setTabNameMenuOpen] = useState(false);
  const [tabNameDraft, setTabNameDraft] = useState(customTabName);
  const [reloadSpinning, setReloadSpinning] = useState(false);
  const [isEditingZoom, setIsEditingZoom] = useState(false);
  const [zoomDraft, setZoomDraft] = useState('');
  const presetRef = useRef<HTMLDivElement>(null);
  const tabNameRef = useRef<HTMLDivElement>(null);
  const tabNameInputRef = useRef<HTMLInputElement>(null);
  const skipNextBlurCommitRef = useRef(false);

  useEffect(() => {
    if (!presetMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (presetRef.current && !presetRef.current.contains(event.target as Node)) {
        setPresetMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPresetMenuOpen(false);
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [presetMenuOpen]);

  useEffect(() => {
    if (!tabNameMenuOpen) return;
    setTabNameDraft(customTabName);
    const focusId = window.requestAnimationFrame(() => {
      tabNameInputRef.current?.focus();
      tabNameInputRef.current?.select();
    });
    const handlePointerDown = (event: MouseEvent) => {
      if (tabNameRef.current && !tabNameRef.current.contains(event.target as Node)) {
        setTabNameMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTabNameMenuOpen(false);
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.cancelAnimationFrame(focusId);
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [tabNameMenuOpen, customTabName]);

  const activePreset = PRESETS.find((preset) => preset.id === activePresetId);
  const zoomPercent = Math.round(effectiveScale * 100);
  const autoTabPreview =
    sanitizeTabName(pageTitle) ||
    (isSimulatableUrl(activeUrl) ? formatDisplayHost(activeUrl) : '') ||
    'ModeGrid';

  const handleSaveTabName = (e: FormEvent) => {
    e.preventDefault();
    onCustomTabNameChange(tabNameDraft);
    setTabNameMenuOpen(false);
  };

  const handleReloadClick = () => {
    onReloadAll();
    setReloadSpinning(true);
    window.setTimeout(() => setReloadSpinning(false), 450);
  };

  return (
    <header
      className="mg-glass relative z-40 flex h-10 shrink-0 items-center justify-between gap-2 border-b px-2.5 select-none"
      style={{ borderColor: 'var(--mg-border)' }}
    >
      {/* Left: Brand mark, Multi/Single segmented control, Preset menu */}
      <div className="flex shrink-0 items-center gap-1.5">
        <div
          className="flex h-6 w-6 items-center justify-center rounded-md"
          title="ModeGrid"
          style={{
            background: 'linear-gradient(180deg, #2b2b31 0%, #17171b 100%)',
            boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.14)',
          }}
        >
          <svg width="14" height="14" viewBox="0 0 128 128" fill="none" aria-hidden="true">
            <rect x="18" y="28" width="28" height="72" rx="7" fill="#FFFFFF" fillOpacity="0.95" />
            <rect x="22" y="33" width="20" height="62" rx="4" fill="#18181C" />
            <rect x="54" y="32" width="56" height="50" rx="7" fill="#FFFFFF" fillOpacity="0.95" />
            <rect x="58" y="36" width="48" height="42" rx="4" fill="#18181C" />
            <rect x="50" y="88" width="64" height="7" rx="3.5" fill="#FFFFFF" fillOpacity="0.88" />
          </svg>
        </div>

        {/* macOS segmented control */}
        <div
          className="flex items-center rounded-[8px] p-0.5"
          style={{ background: 'var(--mg-segment-bg)' }}
          role="group"
          aria-label="Layout mode"
        >
          {(['multi', 'single'] as const).map((item) => {
            const active = mode === item;
            return (
              <button
                key={item}
                type="button"
                onClick={() => onModeChange(item)}
                className="rounded-[6px] px-2 py-0.5 text-[11.5px] font-medium capitalize transition-all"
                style={{
                  background: active ? 'var(--mg-segment-active)' : 'transparent',
                  color: active ? 'var(--mg-ink)' : 'var(--mg-ink-muted)',
                  boxShadow: active ? 'var(--mg-shadow-segment)' : 'none',
                }}
              >
                {item}
              </button>
            );
          })}
        </div>

        {/* Preset dropdown */}
        <div ref={presetRef} className="relative">
          <button
            type="button"
            onClick={() => setPresetMenuOpen((prev) => !prev)}
            className="flex h-7 items-center gap-1.5 rounded-[8px] border px-2 text-[11.5px] font-medium transition-colors hover:bg-[var(--mg-surface-hover)]"
            style={{
              background: 'var(--mg-surface-muted)',
              borderColor: 'var(--mg-border)',
              color: 'var(--mg-ink)',
            }}
          >
            <Layers className="h-3.5 w-3.5" style={{ color: 'var(--mg-ink-muted)' }} />
            <span className="hidden sm:inline">
              {activePreset ? activePreset.name : 'Custom Layout'}
            </span>
            <ChevronDown className="h-3 w-3" style={{ color: 'var(--mg-ink-muted)' }} />
          </button>

          {presetMenuOpen && (
            <div
              className="mg-popover absolute top-[34px] left-0 z-50 w-[236px] rounded-xl border p-1.5"
              style={{ borderColor: 'var(--mg-border-strong)' }}
            >
              {PRESETS.map((preset) => {
                const selected = preset.id === activePresetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onSelectPreset(preset.id);
                      setPresetMenuOpen(false);
                    }}
                    className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[var(--mg-surface-hover)]"
                  >
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                      {selected && (
                        <Check className="h-3.5 w-3.5" style={{ color: 'var(--mg-accent)' }} />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className="block text-[12.5px] font-medium"
                        style={{ color: 'var(--mg-ink)' }}
                      >
                        {preset.name}
                      </span>
                      <span
                        className="block text-[11px]"
                        style={{ color: 'var(--mg-ink-muted)' }}
                      >
                        {preset.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Center: Safari-style URL pill */}
      <form
        onSubmit={onSubmitUrl}
        className="flex h-7 min-w-0 flex-1 max-w-[460px] items-center gap-1 rounded-[8px] border px-1 transition-colors focus-within:border-[var(--mg-accent)]"
        style={{
          background: 'var(--mg-surface-muted)',
          borderColor: 'var(--mg-border)',
        }}
      >
        <button
          type="button"
          onClick={handleReloadClick}
          disabled={!activeUrl}
          title="Reload all devices"
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[var(--mg-surface-hover)] disabled:opacity-35"
          style={{ color: 'var(--mg-ink-muted)' }}
        >
          <RotateCw
            className={`h-3 w-3 transition-transform duration-300 ${
              reloadSpinning ? 'rotate-180' : ''
            }`}
          />
        </button>

        <input
          ref={urlInputRef}
          type="text"
          value={draftUrl}
          onChange={(e) => onDraftUrlChange(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          placeholder="localhost:3000 or https://example.com"
          aria-label="Target URL"
          className="mg-mono min-w-0 flex-1 bg-transparent px-1 text-[12px] outline-none placeholder:text-[var(--mg-ink-muted)]"
          style={{ color: 'var(--mg-ink)' }}
        />

        {activeUrl && (
          <button
            type="button"
            onClick={onExitToPage}
            title="Exit ModeGrid and open original page"
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[var(--mg-surface-hover)]"
            style={{ color: 'var(--mg-ink-muted)' }}
          >
            <ExternalLink className="h-3 w-3" />
          </button>
        )}
      </form>

      {/* Right: Tab name, URL sync toggle, Frame toggle, Zoom controls, Theme toggle, + Device */}
      <div className="flex shrink-0 items-center gap-1.5">
        <div ref={tabNameRef} className="relative">
          <button
            type="button"
            onClick={() => setTabNameMenuOpen((prev) => !prev)}
            aria-expanded={tabNameMenuOpen}
            aria-haspopup="dialog"
            aria-label="Rename browser tab"
            title={
              customTabName
                ? `Tab name: ${customTabName} — click to rename`
                : `Tab title: ${autoTabPreview} — click to set custom tab name`
            }
            className={
              customTabName
                ? 'flex h-7 items-center gap-1.5 rounded-[8px] border px-2 text-[11.5px] font-medium transition-colors hover:bg-[var(--mg-surface-hover)]'
                : 'flex h-7 w-7 items-center justify-center rounded-[8px] border transition-colors hover:bg-[var(--mg-surface-hover)]'
            }
            style={{
              background: customTabName ? 'var(--mg-accent-soft)' : 'var(--mg-surface-muted)',
              borderColor: customTabName ? 'transparent' : 'var(--mg-border)',
              color: customTabName ? 'var(--mg-accent)' : 'var(--mg-ink-muted)',
            }}
          >
            <Tag className="h-3.5 w-3.5 shrink-0" />
            {customTabName && (
              <span className="max-w-[104px] truncate sm:max-w-[136px]">{customTabName}</span>
            )}
          </button>

          {tabNameMenuOpen && (
            <div
              role="dialog"
              aria-label="Tab name settings"
              className="mg-popover absolute top-[34px] right-0 z-50 w-[264px] rounded-xl border p-2.5"
              style={{ borderColor: 'var(--mg-border-strong)' }}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11.5px] font-semibold" style={{ color: 'var(--mg-ink)' }}>
                  Tab Name
                </span>
                {customTabName && (
                  <button
                    type="button"
                    onClick={() => {
                      onCustomTabNameChange('');
                      setTabNameDraft('');
                      setTabNameMenuOpen(false);
                    }}
                    className="rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors hover:bg-[var(--mg-surface-hover)]"
                    style={{ color: 'var(--mg-accent)' }}
                  >
                    Reset
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveTabName} className="flex items-center gap-1.5">
                <input
                  ref={tabNameInputRef}
                  type="text"
                  value={tabNameDraft}
                  onChange={(e) => setTabNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      e.stopPropagation();
                      setTabNameMenuOpen(false);
                    }
                  }}
                  maxLength={MAX_TAB_NAME_LENGTH}
                  placeholder="Custom browser tab name…"
                  aria-label="Custom browser tab name"
                  className="min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-[12px] outline-none focus:border-[var(--mg-accent)]"
                  style={{
                    background: 'var(--mg-surface)',
                    borderColor: 'var(--mg-border-strong)',
                    color: 'var(--mg-ink)',
                  }}
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium text-white transition-opacity hover:opacity-90"
                  style={{ background: 'var(--mg-accent)' }}
                >
                  Save
                </button>
              </form>

              <p
                className="mt-2 truncate text-[11px]"
                style={{ color: 'var(--mg-ink-muted)' }}
                title={autoTabPreview}
              >
                Auto: {autoTabPreview}
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleSyncUrl}
          aria-pressed={syncUrl}
          aria-label="Toggle URL sync across devices"
          title={
            syncUrl
              ? 'URL sync on — navigation mirrors across open devices'
              : 'URL sync off — click to sync navigation across open devices'
          }
          className="flex h-7 w-7 items-center justify-center rounded-[8px] border transition-colors hover:bg-[var(--mg-surface-hover)]"
          style={{
            background: syncUrl ? 'var(--mg-accent-soft)' : 'var(--mg-surface-muted)',
            borderColor: syncUrl ? 'transparent' : 'var(--mg-border)',
            color: syncUrl ? 'var(--mg-accent)' : 'var(--mg-ink-muted)',
          }}
        >
          {syncUrl ? <Link2 className="h-3.5 w-3.5" /> : <Link2Off className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={onToggleFrames}
          title={showFrames ? 'Switch to frameless viewports' : 'Show device bezels'}
          className="flex h-7 w-7 items-center justify-center rounded-[8px] border transition-colors hover:bg-[var(--mg-surface-hover)]"
          style={{
            background: showFrames ? 'var(--mg-accent-soft)' : 'var(--mg-surface-muted)',
            borderColor: showFrames ? 'transparent' : 'var(--mg-border)',
            color: showFrames ? 'var(--mg-accent)' : 'var(--mg-ink-muted)',
          }}
        >
          <Smartphone className="h-3.5 w-3.5" />
        </button>

        {/* Zoom control pill */}
        <div
          className="hidden h-7 items-center rounded-[8px] border p-0.5 md:flex"
          style={{
            background: 'var(--mg-surface-muted)',
            borderColor: 'var(--mg-border)',
          }}
        >
          <button
            type="button"
            onClick={onZoomFit}
            title="Auto-fit all devices (⌘0)"
            className="rounded-[6px] px-1.5 py-0.5 text-[11px] font-medium transition-colors"
            style={{
              background: zoomMode === 'fit' ? 'var(--mg-segment-active)' : 'transparent',
              color: zoomMode === 'fit' ? 'var(--mg-ink)' : 'var(--mg-ink-muted)',
              boxShadow: zoomMode === 'fit' ? 'var(--mg-shadow-segment)' : 'none',
            }}
          >
            Fit
          </button>
          <button
            type="button"
            onClick={() => onZoomStep(-0.1)}
            title="Zoom out (⌘-)"
            className="flex h-5 w-5 items-center justify-center rounded-[6px] transition-colors hover:bg-[var(--mg-surface-hover)]"
            style={{ color: 'var(--mg-ink-muted)' }}
          >
            <Minus className="h-3 w-3" />
          </button>
          <input
            type="text"
            inputMode="numeric"
            value={isEditingZoom ? zoomDraft : `${zoomPercent}%`}
            onChange={(e) => setZoomDraft(e.target.value)}
            onFocus={(e) => {
              skipNextBlurCommitRef.current = false;
              setIsEditingZoom(true);
              setZoomDraft(String(zoomPercent));
              const input = e.currentTarget;
              window.requestAnimationFrame(() => input.select());
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                const parsed = parseZoomPercent(zoomDraft);
                if (parsed !== null) {
                  onZoomSet(parsed);
                }
                skipNextBlurCommitRef.current = true;
                setIsEditingZoom(false);
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                skipNextBlurCommitRef.current = true;
                setIsEditingZoom(false);
                setZoomDraft(String(zoomPercent));
                e.currentTarget.blur();
              }
            }}
            onBlur={() => {
              if (skipNextBlurCommitRef.current) {
                skipNextBlurCommitRef.current = false;
                return;
              }
              if (isEditingZoom) {
                const parsed = parseZoomPercent(zoomDraft);
                if (parsed !== null && Math.round(parsed * 100) !== zoomPercent) {
                  onZoomSet(parsed);
                }
                setIsEditingZoom(false);
              }
            }}
            aria-label="Zoom percentage"
            title="Click to enter custom zoom (25%–150%)"
            className="mg-mono h-5 w-11 rounded-[6px] bg-transparent text-center text-[11px] outline-none transition-colors hover:bg-[var(--mg-surface-hover)] focus:bg-[var(--mg-surface)] focus:ring-1 focus:ring-[var(--mg-accent)]"
            style={{ color: 'var(--mg-ink-secondary)' }}
          />
          <button
            type="button"
            onClick={() => onZoomStep(0.1)}
            title="Zoom in (⌘+)"
            className="flex h-5 w-5 items-center justify-center rounded-[6px] transition-colors hover:bg-[var(--mg-surface-hover)]"
            style={{ color: 'var(--mg-ink-muted)' }}
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>

        {/* Theme cycle button */}
        <button
          type="button"
          onClick={onCycleTheme}
          title={`Theme: ${theme} (click to cycle)`}
          className="flex h-7 w-7 items-center justify-center rounded-[8px] border transition-colors hover:bg-[var(--mg-surface-hover)]"
          style={{
            background: 'var(--mg-surface-muted)',
            borderColor: 'var(--mg-border)',
            color: 'var(--mg-ink-muted)',
          }}
        >
          {theme === 'light' && <Sun className="h-3.5 w-3.5" />}
          {theme === 'dark' && <Moon className="h-3.5 w-3.5" />}
          {theme === 'system' && <Monitor className="h-3.5 w-3.5" />}
        </button>

        {/* + Device trigger */}
        <button
          type="button"
          onClick={onTogglePicker}
          title={mode === 'multi' ? 'Add device (⌘K)' : 'Switch device (⌘K)'}
          className="flex h-7 items-center gap-1 rounded-[8px] px-2 text-[11.5px] font-medium text-white transition-opacity hover:opacity-90"
          style={{ background: 'var(--mg-accent)' }}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{mode === 'multi' ? 'Device' : 'Switch'}</span>
        </button>
      </div>
    </header>
  );
}
