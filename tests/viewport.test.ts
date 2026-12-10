import { describe, expect, it } from 'vitest';
import {
  clampZoom,
  computeFitScale,
  MAX_ZOOM,
  MIN_ZOOM,
  parseZoomPercent,
} from '../src/shared/viewport';

describe('viewport scaling math', () => {
  it('caps fit scale at maxScale (1.0) when a single phone fits with room to spare', () => {
    const scale = computeFitScale(
      [{ width: 417, height: 884 }],
      { width: 1440, height: 1000 }
    );
    expect(scale).toBe(1);
  });

  it('scales down multi-device row so all devices fit horizontally and vertically', () => {
    const phone = { width: 417, height: 884 };
    const laptop = { width: 1308, height: 892 };
    const container = { width: 1280, height: 760 };

    const scale = computeFitScale([phone, laptop], container);
    expect(scale).toBeGreaterThan(0.5);
    expect(scale).toBeLessThan(0.8);

    const totalScaledWidth = (phone.width + laptop.width) * scale + 28;
    expect(totalScaledWidth).toBeLessThanOrEqual(container.width);
  });

  it('fits a frameless Phone + Laptop pair at 1.0 scale on a 1900x920 stage and scales on height-constrained stages', () => {
    const phone = { width: 395, height: 854 };
    const laptop = { width: 1282, height: 834 };

    expect(computeFitScale([phone, laptop], { width: 1900, height: 920 })).toBe(1);

    const constrainedContainer = { width: 1900, height: 800 };
    const constrainedScale = computeFitScale([phone, laptop], constrainedContainer);
    expect(constrainedScale).toBeLessThan(1);
    expect(Math.max(phone.height, laptop.height) * constrainedScale + 24 + 32).toBeLessThanOrEqual(
      constrainedContainer.height
    );
  });

  it('clamps fit scale to minScale on tiny viewports', () => {
    const scale = computeFitScale(
      [{ width: 1920, height: 1080 }, { width: 1728, height: 1117 }],
      { width: 320, height: 240 }
    );
    expect(scale).toBe(0.2);
  });

  it('returns 1 for empty item list or zero container', () => {
    expect(computeFitScale([], { width: 1200, height: 800 })).toBe(1);
    expect(computeFitScale([{ width: 400, height: 800 }], { width: 0, height: 800 })).toBe(1);
  });

  it('clamps manual zoom within supported bounds', () => {
    expect(clampZoom(0.05)).toBe(MIN_ZOOM);
    expect(clampZoom(3.5)).toBe(MAX_ZOOM);
    expect(clampZoom(Number.NaN)).toBe(1);
    expect(clampZoom(0.754)).toBe(0.75);
  });

  it('parses custom zoom percentage inputs and rejects invalid values', () => {
    expect(parseZoomPercent('80')).toBe(0.8);
    expect(parseZoomPercent('125%')).toBe(1.25);
    expect(parseZoomPercent(' 60 % ')).toBe(0.6);
    expect(parseZoomPercent('10')).toBe(MIN_ZOOM);
    expect(parseZoomPercent('300%')).toBe(MAX_ZOOM);
    expect(parseZoomPercent('')).toBeNull();
    expect(parseZoomPercent('abc')).toBeNull();
    expect(parseZoomPercent('0')).toBeNull();
    expect(parseZoomPercent('-50')).toBeNull();
  });
});
