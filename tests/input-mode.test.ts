import { describe, expect, it } from 'vitest';
import {
  FRAME_NAME_PREFIX,
  buildFrameName,
  parseInputModeFromFrameName,
} from '../src/shared/input-mode';

describe('frame input mode encoding', () => {
  it('builds and parses touch and mouse frame names', () => {
    const touchName = buildFrameName('iphone-16-pro-1', 'touch');
    const mouseName = buildFrameName('macbook-air-13-2', 'mouse');

    expect(touchName).toBe(`${FRAME_NAME_PREFIX}touch:iphone-16-pro-1`);
    expect(mouseName).toBe(`${FRAME_NAME_PREFIX}mouse:macbook-air-13-2`);

    expect(parseInputModeFromFrameName(touchName)).toBe('touch');
    expect(parseInputModeFromFrameName(mouseName)).toBe('mouse');
  });

  it('returns null for non-ModeGrid or malformed frame names', () => {
    expect(parseInputModeFromFrameName('')).toBeNull();
    expect(parseInputModeFromFrameName('iphone-16-pro-1')).toBeNull();
    expect(parseInputModeFromFrameName('modegrid:stylus:abc')).toBeNull();
    expect(parseInputModeFromFrameName('modegrid:touch')).toBeNull();
  });
});
