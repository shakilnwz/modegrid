import {
  type EmulatedInputMode,
  type TouchEmulatorHandle,
  createTouchEmulator,
  parseInputModeFromName,
} from './touch-emulator-core';

(() => {
  const ancestors = window.location.ancestorOrigins;
  const isDirectModeGridFrame =
    window.self !== window.top &&
    window.parent === window.top &&
    Boolean(
      ancestors &&
        ancestors.length === 1 &&
        ancestors[0].startsWith('chrome-extension://')
    );

  if (!isDirectModeGridFrame) return;

  let emulator: TouchEmulatorHandle | null = null;

  const initialMode = parseInputModeFromName(window.name);
  if (initialMode) {
    emulator = createTouchEmulator(window, initialMode);
  }

  window.addEventListener('modegrid:input-mode', (event: Event) => {
    const detail = (event as CustomEvent<unknown>).detail;
    const attr = window.document?.documentElement?.getAttribute('data-modegrid-input');
    const candidate = typeof detail === 'string' ? detail : attr;
    if (candidate !== 'touch' && candidate !== 'mouse') return;

    const nextMode: EmulatedInputMode = candidate;
    if (emulator) {
      emulator.setMode(nextMode);
    } else {
      emulator = createTouchEmulator(window, nextMode);
    }
  });
})();
