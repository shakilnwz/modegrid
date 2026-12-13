import { describe, expect, it } from 'vitest';
import {
  DEVICE_CATALOG,
  PRESETS,
  createActiveDevice,
  defaultInputModeForCategory,
  findDeviceSpec,
  getEffectiveDimensions,
  getEffectiveInputMode,
  getTotalVisualSize,
} from '../src/shared/devices';

describe('device catalog and presets', () => {
  it('has unique device IDs and valid preset device references', () => {
    const ids = new Set(DEVICE_CATALOG.map((d) => d.id));
    expect(ids.size).toBe(DEVICE_CATALOG.length);

    for (const preset of PRESETS) {
      expect(preset.deviceIds.length).toBeGreaterThan(0);
      for (const deviceId of preset.deviceIds) {
        expect(findDeviceSpec(deviceId)).toBeDefined();
      }
    }

    // Default first preset launches Multi Phone + Laptop layout.
    expect(PRESETS[0].mode).toBe('multi');
    expect(PRESETS[0].deviceIds).toEqual(['iphone-16-pro', 'macbook-air-13']);

    // Expanded catalog includes Pixel 5 and additional developer viewports.
    expect(findDeviceSpec('pixel-5')).toMatchObject({ width: 393, height: 851 });
    for (const id of [
      'iphone-15',
      'iphone-13-mini',
      'galaxy-z-fold-5',
      'compact-320',
      'galaxy-tab-s9',
      'surface-pro-7',
      'laptop-1366',
      'macbook-air-15',
      'desktop-1440p',
    ]) {
      expect(findDeviceSpec(id)).toBeDefined();
    }
  });

  it('applies custom dimensions and rotation swaps accurately', () => {
    const spec = findDeviceSpec('iphone-16-pro')!;
    const active = createActiveDevice(spec.id);

    expect(getEffectiveDimensions(spec, active)).toEqual({ width: 393, height: 852 });

    const rotated = { ...active, rotated: true };
    expect(getEffectiveDimensions(spec, rotated)).toEqual({ width: 852, height: 393 });

    const customRotated = {
      ...active,
      rotated: true,
      customWidth: 400,
      customHeight: 800,
    };
    expect(getEffectiveDimensions(spec, customRotated)).toEqual({ width: 800, height: 400 });
  });

  it('adds bezel chrome dimensions only when frames are enabled', () => {
    const framed = getTotalVisualSize({ width: 1280, height: 832 }, 'laptop', true);
    const frameless = getTotalVisualSize({ width: 1280, height: 832 }, 'laptop', false);

    expect(framed.width).toBeGreaterThan(1280);
    expect(framed.height).toBeGreaterThan(832);
    expect(frameless).toEqual({ width: 1282, height: 834 });
  });

  it('defaults input mode by device category and allows per-device overrides', () => {
    expect(defaultInputModeForCategory('phone')).toBe('touch');
    expect(defaultInputModeForCategory('tablet')).toBe('touch');
    expect(defaultInputModeForCategory('laptop')).toBe('mouse');
    expect(defaultInputModeForCategory('desktop')).toBe('mouse');

    const phoneSpec = findDeviceSpec('iphone-16-pro')!;
    const laptopSpec = findDeviceSpec('macbook-air-13')!;
    const phoneActive = createActiveDevice(phoneSpec.id);
    const laptopActive = createActiveDevice(laptopSpec.id);

    expect(getEffectiveInputMode(phoneSpec, phoneActive)).toBe('touch');
    expect(getEffectiveInputMode(laptopSpec, laptopActive)).toBe('mouse');

    expect(getEffectiveInputMode(phoneSpec, { ...phoneActive, inputMode: 'mouse' })).toBe('mouse');
    expect(getEffectiveInputMode(laptopSpec, { ...laptopActive, inputMode: 'touch' })).toBe('touch');
  });
});
