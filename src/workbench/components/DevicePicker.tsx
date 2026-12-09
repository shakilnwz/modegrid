import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Laptop, Monitor, Plus, Search, Smartphone, Tablet, Trash2 } from 'lucide-react';
import {
  DEVICE_CATALOG,
  type DeviceCategory,
  type DeviceSpec,
  defaultFrameStyleForCategory,
} from '../../shared/devices';

interface DevicePickerProps {
  open: boolean;
  mode: 'single' | 'multi';
  customDevices: DeviceSpec[];
  onClose: () => void;
  onSelectDevice: (deviceId: string) => void;
  onAddCustomDevice: (spec: DeviceSpec) => void;
  onDeleteCustomDevice: (deviceId: string) => void;
}

const CATEGORY_LABELS: Record<DeviceCategory, string> = {
  phone: 'Phones',
  tablet: 'Tablets',
  laptop: 'Laptops',
  desktop: 'Desktop',
};

function CategoryIcon({ category }: { category: DeviceCategory }) {
  switch (category) {
    case 'phone':
      return <Smartphone className="h-3.5 w-3.5" />;
    case 'tablet':
      return <Tablet className="h-3.5 w-3.5" />;
    case 'laptop':
      return <Laptop className="h-3.5 w-3.5" />;
    case 'desktop':
      return <Monitor className="h-3.5 w-3.5" />;
  }
}

export function DevicePicker({
  open,
  mode,
  customDevices,
  onClose,
  onSelectDevice,
  onAddCustomDevice,
  onDeleteCustomDevice,
}: DevicePickerProps) {
  const [query, setQuery] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customWidth, setCustomWidth] = useState('390');
  const [customHeight, setCustomHeight] = useState('844');
  const [customCategory, setCustomCategory] = useState<DeviceCategory>('phone');

  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setShowCustomForm(false);
      return;
    }
    const id = window.setTimeout(() => searchRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    return () => window.removeEventListener('mousedown', handlePointerDown);
  }, [open, onClose]);

  const allDevices = useMemo(() => [...customDevices, ...DEVICE_CATALOG], [customDevices]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = q
      ? allDevices.filter(
          (d) =>
            d.name.toLowerCase().includes(q) ||
            d.category.toLowerCase().includes(q) ||
            `${d.width}x${d.height}`.includes(q)
        )
      : allDevices;

    const order: DeviceCategory[] = ['phone', 'tablet', 'laptop', 'desktop'];
    return order
      .map((cat) => ({
        category: cat,
        label: CATEGORY_LABELS[cat],
        items: matches.filter((d) => d.category === cat),
      }))
      .filter((group) => group.items.length > 0);
  }, [allDevices, query]);

  if (!open) return null;

  const handleCreateCustom = (e: FormEvent) => {
    e.preventDefault();
    const width = Math.min(3840, Math.max(200, Number.parseInt(customWidth, 10) || 390));
    const height = Math.min(3840, Math.max(200, Number.parseInt(customHeight, 10) || 844));
    const name = customName.trim() || `Custom ${width}×${height}`;

    const spec: DeviceSpec = {
      id: `custom-${Date.now().toString(36)}`,
      name,
      category: customCategory,
      width,
      height,
      frameStyle: defaultFrameStyleForCategory(customCategory),
      custom: true,
    };

    onAddCustomDevice(spec);
    onSelectDevice(spec.id);
    onClose();
  };

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label="Device picker"
      className="mg-popover absolute top-[58px] right-3 z-50 w-[336px] overflow-hidden rounded-2xl border"
      style={{ borderColor: 'var(--mg-border-strong)' }}
    >
      {/* Spotlight search bar */}
      <div
        className="flex items-center gap-2 border-b px-3 py-2.5"
        style={{ borderColor: 'var(--mg-border)' }}
      >
        <Search className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--mg-ink-muted)' }} />
        <input
          ref={searchRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'Enter' && filteredGroups[0]?.items[0]) {
              onSelectDevice(filteredGroups[0].items[0].id);
              onClose();
            }
          }}
          placeholder={
            mode === 'multi' ? 'Add device to layout…' : 'Switch active device…'
          }
          className="w-full bg-transparent text-[13px] outline-none placeholder:text-[var(--mg-ink-muted)]"
          style={{ color: 'var(--mg-ink)' }}
        />
        <kbd
          className="mg-mono shrink-0 rounded px-1.5 py-0.5 text-[10px]"
          style={{
            color: 'var(--mg-ink-muted)',
            background: 'var(--mg-surface-muted)',
          }}
        >
          ⌘K
        </kbd>
      </div>

      {/* Catalog list */}
      <div className="mg-scrollbar max-h-[320px] overflow-y-auto p-1.5">
        {filteredGroups.length === 0 ? (
          <div className="py-8 text-center text-[12px]" style={{ color: 'var(--mg-ink-muted)' }}>
            No matching devices
          </div>
        ) : (
          filteredGroups.map((group) => (
            <div key={group.category} className="mb-1.5 last:mb-0">
              <div
                className="px-2.5 py-1 text-[10px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--mg-ink-muted)' }}
              >
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((device) => (
                  <div
                    key={device.id}
                    className="group/row flex items-center justify-between rounded-lg px-2 py-1.5 transition-colors hover:bg-[var(--mg-surface-hover)]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectDevice(device.id);
                        onClose();
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                        style={{
                          background: 'var(--mg-surface-muted)',
                          color: 'var(--mg-ink-secondary)',
                        }}
                      >
                        <CategoryIcon category={device.category} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className="block truncate text-[12.5px] font-medium"
                          style={{ color: 'var(--mg-ink)' }}
                        >
                          {device.name}
                        </span>
                      </span>
                      <span
                        className="mg-mono shrink-0 text-[11px]"
                        style={{ color: 'var(--mg-ink-muted)' }}
                      >
                        {device.width}×{device.height}
                      </span>
                    </button>

                    {device.custom && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomDevice(device.id)}
                        title="Delete custom device"
                        className="ml-1.5 flex h-5 w-5 shrink-0 items-center justify-center rounded opacity-0 transition-opacity group-hover/row:opacity-100 hover:bg-[var(--mg-surface-muted)]"
                        style={{ color: 'var(--mg-ink-muted)' }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Custom device builder footer */}
      <div className="border-t p-2" style={{ borderColor: 'var(--mg-border)' }}>
        {showCustomForm ? (
          <form onSubmit={handleCreateCustom} className="space-y-2 p-1">
            <div className="flex gap-1.5">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Device name (optional)"
                className="flex-1 rounded-lg border px-2.5 py-1 text-[12px] outline-none"
                style={{
                  background: 'var(--mg-surface)',
                  borderColor: 'var(--mg-border-strong)',
                  color: 'var(--mg-ink)',
                }}
              />
              <select
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value as DeviceCategory)}
                className="rounded-lg border px-2 py-1 text-[12px] outline-none"
                style={{
                  background: 'var(--mg-surface)',
                  borderColor: 'var(--mg-border-strong)',
                  color: 'var(--mg-ink)',
                }}
              >
                <option value="phone">Phone</option>
                <option value="tablet">Tablet</option>
                <option value="laptop">Laptop</option>
                <option value="desktop">Desktop</option>
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={200}
                max={3840}
                value={customWidth}
                onChange={(e) => setCustomWidth(e.target.value)}
                placeholder="Width"
                aria-label="Custom width"
                className="mg-mono w-20 rounded-lg border px-2 py-1 text-center text-[12px] outline-none"
                style={{
                  background: 'var(--mg-surface)',
                  borderColor: 'var(--mg-border-strong)',
                  color: 'var(--mg-ink)',
                }}
              />
              <span className="text-[11px]" style={{ color: 'var(--mg-ink-muted)' }}>
                ×
              </span>
              <input
                type="number"
                min={200}
                max={3840}
                value={customHeight}
                onChange={(e) => setCustomHeight(e.target.value)}
                placeholder="Height"
                aria-label="Custom height"
                className="mg-mono w-20 rounded-lg border px-2 py-1 text-center text-[12px] outline-none"
                style={{
                  background: 'var(--mg-surface)',
                  borderColor: 'var(--mg-border-strong)',
                  color: 'var(--mg-ink)',
                }}
              />
              <div className="flex-1" />
              <button
                type="button"
                onClick={() => setShowCustomForm(false)}
                className="rounded-lg px-2 py-1 text-[11.5px] font-medium hover:bg-[var(--mg-surface-hover)]"
                style={{ color: 'var(--mg-ink-muted)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg px-2.5 py-1 text-[11.5px] font-medium text-white"
                style={{ background: 'var(--mg-accent)' }}
              >
                Add
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setShowCustomForm(true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-[12px] font-medium transition-colors hover:bg-[var(--mg-surface-hover)]"
            style={{ color: 'var(--mg-accent)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            Custom Viewport Size
          </button>
        )}
      </div>
    </div>
  );
}
