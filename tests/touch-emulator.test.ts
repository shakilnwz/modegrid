import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LONG_PRESS_DURATION_MS,
  TOUCH_JITTER_SLOP_PX,
  TOUCH_SCROLL_SLOP_PX,
  createTouchEmulator,
  evaluateTouchMediaQuery,
  parseInputModeFromName,
  parseTouchAction,
} from '../src/content/touch-emulator-core';

class MockEvent {
  type: string;
  bubbles: boolean;
  cancelable: boolean;
  target: unknown = null;
  currentTarget: unknown = null;
  defaultPrevented = false;
  propagationStopped = false;
  immediatePropagationStopped = false;
  [key: string]: unknown;

  constructor(type: string, init: Record<string, unknown> = {}) {
    this.type = type;
    this.bubbles = Boolean(init.bubbles);
    this.cancelable = Boolean(init.cancelable);
    Object.assign(this, init);
  }

  preventDefault() {
    if (this.cancelable) {
      this.defaultPrevented = true;
    }
  }

  stopPropagation() {
    this.propagationStopped = true;
  }

  stopImmediatePropagation() {
    this.propagationStopped = true;
    this.immediatePropagationStopped = true;
  }
}

class MockTouch {
  [key: string]: unknown;
  constructor(init: Record<string, unknown>) {
    Object.assign(this, init);
  }
}

interface ListenerRecord {
  listener: (ev: MockEvent) => void;
  capture: boolean;
}

class MockEmitter {
  protected listeners = new Map<string, ListenerRecord[]>();

  addEventListener(
    type: string,
    listener: (ev: MockEvent) => void,
    options?: boolean | { capture?: boolean }
  ) {
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
    const list = this.listeners.get(type) ?? [];
    list.push({ listener, capture });
    this.listeners.set(type, list);
  }

  removeEventListener(
    type: string,
    listener: (ev: MockEvent) => void,
    options?: boolean | { capture?: boolean }
  ) {
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
    const list = this.listeners.get(type) ?? [];
    this.listeners.set(
      type,
      list.filter((entry) => entry.listener !== listener || entry.capture !== capture)
    );
  }

  invokePhase(event: MockEvent, capture: boolean) {
    const list = [...(this.listeners.get(event.type) ?? [])];
    for (const entry of list) {
      if (entry.capture !== capture) continue;
      event.currentTarget = this;
      entry.listener(event);
      if (event.immediatePropagationStopped) break;
    }
  }
}

function createMockDomWindow() {
  const winEmitter = new MockEmitter();
  const targetEmitter = new MockEmitter();
  const dispatched: MockEvent[] = [];

  const target = {
    tagName: 'DIV',
    addEventListener: targetEmitter.addEventListener.bind(targetEmitter),
    removeEventListener: targetEmitter.removeEventListener.bind(targetEmitter),
    dispatchEvent(event: MockEvent) {
      event.target = target;
      winEmitter.invokePhase(event, true);
      if (!event.propagationStopped) {
        targetEmitter.invokePhase(event, true);
        targetEmitter.invokePhase(event, false);
      }
      if (event.bubbles && !event.propagationStopped) {
        winEmitter.invokePhase(event, false);
      }
      dispatched.push(event);
      return !event.defaultPrevented;
    },
  };

  const win = {
    navigator: { maxTouchPoints: 0 },
    scrollX: 0,
    scrollY: 0,
    Event: MockEvent,
    MouseEvent: MockEvent,
    PointerEvent: MockEvent,
    Touch: MockTouch,
    TouchEvent: MockEvent,
    MediaQueryListEvent: MockEvent,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    matchMedia: (query: string) => ({
      media: query,
      matches: false,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => true,
    }),
    addEventListener: winEmitter.addEventListener.bind(winEmitter),
    removeEventListener: winEmitter.removeEventListener.bind(winEmitter),
    dispatchEvent(event: MockEvent) {
      event.target = win;
      winEmitter.invokePhase(event, true);
      if (!event.propagationStopped) {
        winEmitter.invokePhase(event, false);
      }
      return !event.defaultPrevented;
    },
  };

  return {
    win: win as unknown as Window,
    target,
    dispatched,
    emitMouseSequence(type: string, coords: { x: number; y: number; button?: number }) {
      const ev = new MockEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        pointerType: 'mouse',
        button: coords.button ?? 0,
        clientX: coords.x,
        clientY: coords.y,
        screenX: coords.x,
        screenY: coords.y,
      });
      return target.dispatchEvent(ev);
    },
  };
}

describe('touch-emulator-core pure helpers', () => {
  it('parses input mode from frame names', () => {
    expect(parseInputModeFromName('modegrid:touch:iphone-1')).toBe('touch');
    expect(parseInputModeFromName('modegrid:mouse:macbook-1')).toBe('mouse');
    expect(parseInputModeFromName('plain-frame')).toBeNull();
  });

  it('evaluates pointer and hover media queries in touch mode only', () => {
    expect(evaluateTouchMediaQuery('(pointer: coarse)', 'touch')).toBe(true);
    expect(evaluateTouchMediaQuery('(any-pointer: coarse)', 'touch')).toBe(true);
    expect(evaluateTouchMediaQuery('(hover: none)', 'touch')).toBe(true);
    expect(evaluateTouchMediaQuery('only screen and (pointer: fine)', 'touch')).toBe(false);
    expect(evaluateTouchMediaQuery('(hover: hover)', 'touch')).toBe(false);
    expect(evaluateTouchMediaQuery('(min-width: 768px)', 'touch')).toBeNull();
    expect(evaluateTouchMediaQuery('(pointer: coarse)', 'mouse')).toBeNull();
  });

  it('parses CSS touch-action axis rules', () => {
    expect(parseTouchAction('auto')).toEqual({ allowX: true, allowY: true });
    expect(parseTouchAction('manipulation')).toEqual({ allowX: true, allowY: true });
    expect(parseTouchAction('none')).toEqual({ allowX: false, allowY: false });
    expect(parseTouchAction('pan-x')).toEqual({ allowX: true, allowY: false });
    expect(parseTouchAction('pan-y')).toEqual({ allowX: false, allowY: true });
    expect(parseTouchAction('pan-x pan-y')).toEqual({ allowX: true, allowY: true });
  });
});

describe('createTouchEmulator interaction & environment behavior', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('emulates maxTouchPoints, ontouchstart, and matchMedia reversibly', () => {
    const { win } = createMockDomWindow();
    const handle = createTouchEmulator(win, 'touch');

    const mql = win.matchMedia('(pointer: coarse)');
    const changes: boolean[] = [];
    mql.addEventListener('change', (ev) => {
      changes.push((ev as MediaQueryListEvent).matches);
    });

    expect(win.navigator.maxTouchPoints).toBe(5);
    expect('ontouchstart' in win).toBe(true);
    expect(mql.matches).toBe(true);
    expect(win.matchMedia('(hover: hover)').matches).toBe(false);

    handle.setMode('mouse');
    expect(win.navigator.maxTouchPoints).toBe(0);
    expect('ontouchstart' in win).toBe(false);
    expect(mql.matches).toBe(false);
    expect(changes).toEqual([false]);

    handle.setMode('touch');
    expect(mql.matches).toBe(true);
    expect(changes).toEqual([false, true]);

    handle.destroy();
    expect(win.navigator.maxTouchPoints).toBe(0);
  });

  it('translates clean tap into touchstart + touchend and allows click', () => {
    const { win, target, dispatched, emitMouseSequence } = createMockDomWindow();
    const seen: string[] = [];
    target.addEventListener('pointerdown', (e) => seen.push(`pointerdown:${e.pointerType}`));
    target.addEventListener('touchstart', () => seen.push('touchstart'));
    target.addEventListener('pointerup', (e) => seen.push(`pointerup:${e.pointerType}`));
    target.addEventListener('touchend', () => seen.push('touchend'));
    target.addEventListener('click', () => seen.push('click'));

    const handle = createTouchEmulator(win, 'touch');

    emitMouseSequence('pointerdown', { x: 100, y: 150 });
    vi.advanceTimersByTime(120);
    emitMouseSequence('pointerup', { x: 100, y: 150 });
    const clickAllowed = emitMouseSequence('click', { x: 100, y: 150 });

    expect(seen).toEqual([
      'pointerdown:touch',
      'touchstart',
      'pointerup:touch',
      'touchend',
      'click',
    ]);
    expect(clickAllowed).toBe(true);
    expect(dispatched.some((e) => e.type === 'contextmenu')).toBe(false);

    handle.destroy();
  });

  it('fires contextmenu on long-press and suppresses trailing click', () => {
    const { win, target, dispatched, emitMouseSequence } = createMockDomWindow();
    const seen: string[] = [];
    target.addEventListener('contextmenu', () => seen.push('contextmenu'));
    target.addEventListener('click', () => seen.push('click'));

    const handle = createTouchEmulator(win, 'touch');

    emitMouseSequence('pointerdown', { x: 80, y: 120 });
    // Tiny jitter under TOUCH_JITTER_SLOP_PX should not cancel long-press
    emitMouseSequence('pointermove', { x: 80 + (TOUCH_JITTER_SLOP_PX - 1), y: 120 });

    vi.advanceTimersByTime(LONG_PRESS_DURATION_MS);
    expect(seen).toEqual(['contextmenu']);

    emitMouseSequence('pointerup', { x: 80, y: 120 });
    const clickAllowed = emitMouseSequence('click', { x: 80, y: 120 });

    expect(clickAllowed).toBe(false);
    expect(seen).toEqual(['contextmenu']);
    expect(dispatched.some((e) => e.type === 'contextmenu')).toBe(true);

    handle.destroy();
  });

  it('cancels long-press when dragging past slop, emits touchmove, and suppresses trailing click', () => {
    const { win, target, emitMouseSequence } = createMockDomWindow();
    const seen: string[] = [];
    target.addEventListener('touchmove', () => seen.push('touchmove'));
    target.addEventListener('contextmenu', () => seen.push('contextmenu'));
    target.addEventListener('click', () => seen.push('click'));

    const handle = createTouchEmulator(win, 'touch');

    emitMouseSequence('pointerdown', { x: 50, y: 200 });
    emitMouseSequence('pointermove', { x: 50, y: 200 + TOUCH_SCROLL_SLOP_PX + 8 });

    vi.advanceTimersByTime(LONG_PRESS_DURATION_MS + 50);
    emitMouseSequence('pointerup', { x: 50, y: 200 + TOUCH_SCROLL_SLOP_PX + 8 });
    const clickAllowed = emitMouseSequence('click', { x: 50, y: 200 + TOUCH_SCROLL_SLOP_PX + 8 });

    expect(seen).toEqual(['touchmove']);
    expect(clickAllowed).toBe(false);

    handle.destroy();
  });

  it('stops intercepting pointer events when switched to mouse mode', () => {
    const { win, target, emitMouseSequence } = createMockDomWindow();
    const seen: string[] = [];
    target.addEventListener('pointerdown', (e) => seen.push(`pointerdown:${e.pointerType}`));
    target.addEventListener('touchstart', () => seen.push('touchstart'));

    const handle = createTouchEmulator(win, 'touch');
    handle.setMode('mouse');

    emitMouseSequence('pointerdown', { x: 40, y: 40 });
    expect(seen).toEqual(['pointerdown:mouse']);

    handle.destroy();
  });
});
