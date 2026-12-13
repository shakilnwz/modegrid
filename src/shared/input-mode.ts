import type { InputMode } from './devices';

export const FRAME_NAME_PREFIX = 'modegrid:';

/**
 * Encodes the device input emulation mode and instance ID into the iframe's window.name
 * so MAIN-world content scripts can initialize with the right mode at document_start.
 */
export function buildFrameName(instanceId: string, inputMode: InputMode): string {
  return `${FRAME_NAME_PREFIX}${inputMode}:${instanceId}`;
}

/**
 * Extracts the ModeGrid input mode from a frame window.name, or null if not ModeGrid-managed.
 */
export function parseInputModeFromFrameName(name: string): InputMode | null {
  if (name.startsWith(`${FRAME_NAME_PREFIX}touch:`)) return 'touch';
  if (name.startsWith(`${FRAME_NAME_PREFIX}mouse:`)) return 'mouse';
  return null;
}
