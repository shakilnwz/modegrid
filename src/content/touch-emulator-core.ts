export type EmulatedInputMode = 'touch' | 'mouse';

export const LONG_PRESS_DURATION_MS = 500;
export const TOUCH_JITTER_SLOP_PX = 4;
export const TOUCH_SCROLL_SLOP_PX = 10;

const FRAME_NAME_PREFIX = 'modegrid:';
const TOUCH_STYLE_ID = '__modegrid-touch-style';
const TOUCH_INDICATOR_ID = '__modegrid-touch-indicator';
const TOUCH_ATTR = 'data-modegrid-touch';

const TOUCH_CURSOR_SVG = encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">' +
    '<circle cx="12" cy="12" r="9.5" fill="rgba(24,24,28,0.22)" stroke="rgba(255,255,255,0.88)" stroke-width="1.5"/>' +
    '<circle cx="12" cy="12" r="8" fill="none" stroke="rgba(0,0,0,0.28)" stroke-width="0.75"/>' +
    '</svg>'
);

export function parseInputModeFromName(name: string): EmulatedInputMode | null {
  if (name.startsWith(`${FRAME_NAME_PREFIX}touch:`)) return 'touch';
  if (name.startsWith(`${FRAME_NAME_PREFIX}mouse:`)) return 'mouse';
  return null;
}

/**
 * Evaluates touch-related CSS media queries when emulating touch input.
 * Returns null for queries unrelated to pointer/hover or when in mouse mode.
 */
export function evaluateTouchMediaQuery(query: string, mode: EmulatedInputMode): boolean | null {
  if (mode !== 'touch') return null;

  const normalized = query
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^(?:only\s+)?(?:screen|all)\s+and\s+/, '')
    .replace(/\(\s*/g, '(')
    .replace(/\s*\)/g, ')')
    .replace(/\s*:\s*/g, ': ')
    .trim();

  switch (normalized) {
    case '(pointer: coarse)':
    case '(any-pointer: coarse)':
    case '(hover: none)':
    case '(any-hover: none)':
      return true;
    case '(pointer: fine)':
    case '(any-pointer: fine)':
    case '(hover: hover)':
    case '(any-hover: hover)':
      return false;
    default:
      return null;
  }
}

export function parseTouchAction(value: string): { allowX: boolean; allowY: boolean } {
  const tokens = value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0 || tokens.includes('auto') || tokens.includes('manipulation')) {
    return { allowX: true, allowY: true };
  }
  if (tokens.includes('none')) {
    return { allowX: false, allowY: false };
  }

  const allowX = tokens.some((t) => t === 'pan-x' || t === 'pan-left' || t === 'pan-right');
  const allowY = tokens.some((t) => t === 'pan-y' || t === 'pan-up' || t === 'pan-down');
  if (allowX || allowY) {
    return { allowX, allowY };
  }

  return { allowX: true, allowY: true };
}

interface ActiveGesture {
  pointerId: number;
  touchIdentifier: number;
  target: EventTarget;
  capturedElement: Element | null;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  lastScreenX: number;
  lastScreenY: number;
  didDrag: boolean;
  didLongPress: boolean;
  pointerDownPrevented: boolean;
  touchStartPrevented: boolean;
  longPressTimer: number | null;
}

interface TrackedMediaQuery {
  query: string;
  media: string;
  nativeMql: MediaQueryList;
  getMatches: () => boolean;
  lastMatches: boolean;
  listeners: Set<EventListenerOrEventListenerObject>;
  legacyListeners: Set<(this: MediaQueryList, ev: MediaQueryListEvent) => unknown>;
  getOnChange: () => ((this: MediaQueryList, ev: MediaQueryListEvent) => unknown) | null;
  wrapper: MediaQueryList;
}

export interface TouchEmulatorHandle {
  getMode(): EmulatedInputMode;
  setMode(mode: EmulatedInputMode): void;
  destroy(): void;
}

function isNativeFormControl(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'OPTION') {
    return true;
  }
  return Boolean(el.isContentEditable);
}

function scrollTouchTarget(
  win: Window,
  target: EventTarget,
  deltaX: number,
  deltaY: number
): void {
  const doc = win.document;
  if (!doc || (deltaX === 0 && deltaY === 0)) return;

  let remainingX = deltaX;
  let remainingY = deltaY;
  let allowX = true;
  let allowY = true;

  let current: Element | null =
    target && typeof (target as Node).nodeType === 'number'
      ? ((target as Node).nodeType === 1
          ? (target as Element)
          : (target as Node).parentElement)
      : null;

  const scrollingEl = doc.scrollingElement ?? doc.documentElement;

  while (current && (remainingX !== 0 || remainingY !== 0)) {
    const style = typeof win.getComputedStyle === 'function' ? win.getComputedStyle(current) : null;
    if (style) {
      const ta = parseTouchAction(style.touchAction || '');
      allowX = allowX && ta.allowX;
      allowY = allowY && ta.allowY;
      if (!allowX && !allowY) return;
    }

    const isRootScroller = current === scrollingEl;
    const overflowX = style?.overflowX ?? '';
    const overflowY = style?.overflowY ?? '';

    const canScrollX =
      allowX &&
      remainingX !== 0 &&
      current.scrollWidth > current.clientWidth &&
      (isRootScroller || overflowX === 'auto' || overflowX === 'scroll' || overflowX === 'overlay');

    const canScrollY =
      allowY &&
      remainingY !== 0 &&
      current.scrollHeight > current.clientHeight &&
      (isRootScroller || overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay');

    if (canScrollX) {
      const prevLeft = current.scrollLeft;
      current.scrollLeft = prevLeft + remainingX;
      remainingX -= current.scrollLeft - prevLeft;
    }

    if (canScrollY) {
      const prevTop = current.scrollTop;
      current.scrollTop = prevTop + remainingY;
      remainingY -= current.scrollTop - prevTop;
    }

    current = current.parentElement;
  }
}

export function createTouchEmulator(
  win: Window,
  initialMode: EmulatedInputMode
): TouchEmulatorHandle {
  let mode: EmulatedInputMode = initialMode;
  let destroyed = false;
  let activeGesture: ActiveGesture | null = null;
  let suppressNextClickUntil = 0;
  let nextTouchId = 1;
  let domPending = false;
  let didDefineOnTouchStart = false;
  let indicatorEl: HTMLDivElement | null = null;

  const syntheticEvents = new WeakSet<Event>();
  const trackedMqls = new Set<TrackedMediaQuery>();

  // 1. Reversible navigator.maxTouchPoints override
  const nav = win.navigator;
  const originalMaxTouchDescriptor = nav
    ? Object.getOwnPropertyDescriptor(nav, 'maxTouchPoints')
    : undefined;
  const originalMaxTouchPoints = nav ? Number(nav.maxTouchPoints) || 0 : 0;

  if (nav) {
    try {
      Object.defineProperty(nav, 'maxTouchPoints', {
        configurable: true,
        enumerable: originalMaxTouchDescriptor?.enumerable ?? true,
        get: () => (mode === 'touch' ? 5 : originalMaxTouchPoints),
      });
    } catch {
      // Ignore read-only navigator environments.
    }
  }

  // 2. Reversible window.matchMedia wrapper
  const nativeMatchMedia =
    typeof win.matchMedia === 'function' ? win.matchMedia.bind(win) : null;

  const createMediaChangeEvent = (media: string, matches: boolean): Event => {
    const MqlEventCtor = (win as unknown as { MediaQueryListEvent?: typeof MediaQueryListEvent })
      .MediaQueryListEvent;
    if (typeof MqlEventCtor === 'function') {
      return new MqlEventCtor('change', { media, matches });
    }
    const EventCtor = (win as unknown as { Event?: typeof Event }).Event ?? Event;
    const ev = new EventCtor('change') as Event & { media?: string; matches?: boolean };
    ev.media = media;
    ev.matches = matches;
    return ev;
  };

  const dispatchMqlChange = (entry: TrackedMediaQuery, nextMatches: boolean) => {
    if (nextMatches === entry.lastMatches) return;
    entry.lastMatches = nextMatches;
    const changeEvent = createMediaChangeEvent(entry.media, nextMatches);

    const onChange = entry.getOnChange();
    if (onChange) {
      try {
        onChange.call(entry.wrapper, changeEvent as MediaQueryListEvent);
      } catch {
        // Isolate user listener errors.
      }
    }
    for (const listener of Array.from(entry.listeners)) {
      try {
        if (typeof listener === 'function') {
          listener.call(entry.wrapper, changeEvent);
        } else if (listener && typeof listener.handleEvent === 'function') {
          listener.handleEvent(changeEvent);
        }
      } catch {
        // Isolate user listener errors.
      }
    }
    for (const legacy of Array.from(entry.legacyListeners)) {
      try {
        legacy.call(entry.wrapper, changeEvent as MediaQueryListEvent);
      } catch {
        // Isolate user listener errors.
      }
    }
  };

  if (nativeMatchMedia) {
    const wrappedMatchMedia = (query: string): MediaQueryList => {
      const nativeMql = nativeMatchMedia(query);
      const getMatches = (): boolean => {
        const override = evaluateTouchMediaQuery(query, mode);
        return override !== null ? override : Boolean(nativeMql.matches);
      };

      let onChangeHandler: ((this: MediaQueryList, ev: MediaQueryListEvent) => unknown) | null =
        null;

      const entry: TrackedMediaQuery = {
        query,
        media: nativeMql.media ?? query,
        nativeMql,
        getMatches,
        lastMatches: getMatches(),
        listeners: new Set(),
        legacyListeners: new Set(),
        getOnChange: () => onChangeHandler,
        wrapper: null as unknown as MediaQueryList,
      };

      const onNativeChange = () => {
        if (evaluateTouchMediaQuery(query, mode) !== null) return;
        dispatchMqlChange(entry, Boolean(nativeMql.matches));
      };

      if (typeof nativeMql.addEventListener === 'function') {
        nativeMql.addEventListener('change', onNativeChange);
      }

      const pruneIfUnused = () => {
        if (
          !onChangeHandler &&
          entry.listeners.size === 0 &&
          entry.legacyListeners.size === 0
        ) {
          trackedMqls.delete(entry);
        }
      };

      const wrapper = {
        get media() {
          return nativeMql.media ?? query;
        },
        get matches() {
          return getMatches();
        },
        get onchange() {
          return onChangeHandler;
        },
        set onchange(
          handler: ((this: MediaQueryList, ev: MediaQueryListEvent) => unknown) | null
        ) {
          onChangeHandler = typeof handler === 'function' ? handler : null;
          if (onChangeHandler) {
            entry.lastMatches = getMatches();
            trackedMqls.add(entry);
          } else {
            pruneIfUnused();
          }
        },
        addEventListener(
          type: string,
          listener: EventListenerOrEventListenerObject | null
        ) {
          if (type !== 'change' || !listener) return;
          entry.lastMatches = getMatches();
          entry.listeners.add(listener);
          trackedMqls.add(entry);
        },
        removeEventListener(
          type: string,
          listener: EventListenerOrEventListenerObject | null
        ) {
          if (type !== 'change' || !listener) return;
          entry.listeners.delete(listener);
          pruneIfUnused();
        },
        addListener(listener: ((this: MediaQueryList, ev: MediaQueryListEvent) => unknown) | null) {
          if (typeof listener !== 'function') return;
          entry.lastMatches = getMatches();
          entry.legacyListeners.add(listener);
          trackedMqls.add(entry);
        },
        removeListener(
          listener: ((this: MediaQueryList, ev: MediaQueryListEvent) => unknown) | null
        ) {
          if (typeof listener !== 'function') return;
          entry.legacyListeners.delete(listener);
          pruneIfUnused();
        },
        dispatchEvent(ev: Event) {
          return nativeMql.dispatchEvent ? nativeMql.dispatchEvent(ev) : true;
        },
      } as MediaQueryList;

      entry.wrapper = wrapper;
      return wrapper;
    };

    try {
      (win as { matchMedia: Window['matchMedia'] }).matchMedia = wrappedMatchMedia;
    } catch {
      // Ignore read-only matchMedia environments.
    }
  }

  const notifyMediaQueries = () => {
    for (const entry of Array.from(trackedMqls)) {
      dispatchMqlChange(entry, entry.getMatches());
    }
  };

  // 3. Visual cursor stylesheet & touch indicator DOM management
  const ensureTouchStyle = () => {
    const doc = win.document;
    if (!doc) return;
    const root = doc.documentElement;
    if (!root) {
      if (!domPending) {
        domPending = true;
        doc.addEventListener?.(
          'DOMContentLoaded',
          () => {
            domPending = false;
            if (!destroyed) syncDomMode();
          },
          { once: true }
        );
      }
      return;
    }

    if (mode === 'touch') {
      root.setAttribute(TOUCH_ATTR, 'true');
    } else {
      root.removeAttribute(TOUCH_ATTR);
    }

    if (mode === 'touch' && typeof doc.getElementById === 'function' && !doc.getElementById(TOUCH_STYLE_ID)) {
      const parent = doc.head || root;
      if (parent && typeof doc.createElement === 'function') {
        const style = doc.createElement('style');
        style.id = TOUCH_STYLE_ID;
        style.textContent = `
          :root[${TOUCH_ATTR}="true"],
          :root[${TOUCH_ATTR}="true"] * {
            cursor: url("data:image/svg+xml,${TOUCH_CURSOR_SVG}") 12 12, auto !important;
          }
          #${TOUCH_INDICATOR_ID} {
            position: fixed;
            left: 0;
            top: 0;
            width: 44px;
            height: 44px;
            pointer-events: none;
            z-index: 2147483647;
            transform: translate(-50%, -50%);
            display: none;
          }
          #${TOUCH_INDICATOR_ID}[data-state="holding"],
          #${TOUCH_INDICATOR_ID}[data-state="dragging"],
          #${TOUCH_INDICATOR_ID}[data-state="longpress"] {
            display: block;
          }
          #${TOUCH_INDICATOR_ID} .mg-touch-dot {
            position: absolute;
            left: 50%;
            top: 50%;
            width: 22px;
            height: 22px;
            border-radius: 999px;
            transform: translate(-50%, -50%);
            background: rgba(24, 24, 28, 0.28);
            border: 1.5px solid rgba(255, 255, 255, 0.9);
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
          }
          #${TOUCH_INDICATOR_ID} .mg-touch-ring {
            position: absolute;
            inset: 0;
            width: 44px;
            height: 44px;
            transform: rotate(-90deg);
            opacity: 0;
          }
          #${TOUCH_INDICATOR_ID}[data-state="holding"] .mg-touch-ring {
            animation: mg-ring-fade 120ms linear 120ms forwards;
          }
          #${TOUCH_INDICATOR_ID}[data-state="holding"] .mg-touch-ring-progress {
            stroke-dasharray: 113.1;
            stroke-dashoffset: 113.1;
            animation: mg-ring-progress 380ms linear 120ms forwards;
          }
          #${TOUCH_INDICATOR_ID}[data-state="longpress"] .mg-touch-ring {
            opacity: 1;
          }
          #${TOUCH_INDICATOR_ID}[data-state="longpress"] .mg-touch-ring-progress {
            stroke-dasharray: 113.1;
            stroke-dashoffset: 0;
          }
          #${TOUCH_INDICATOR_ID}[data-state="longpress"] .mg-touch-dot {
            animation: mg-longpress-pulse 220ms ease-out forwards;
          }
          @keyframes mg-ring-fade {
            from { opacity: 0; }
            to { opacity: 1; }
          }
          @keyframes mg-ring-progress {
            from { stroke-dashoffset: 113.1; }
            to { stroke-dashoffset: 0; }
          }
          @keyframes mg-longpress-pulse {
            0% { transform: translate(-50%, -50%) scale(1); }
            50% { transform: translate(-50%, -50%) scale(1.26); background: rgba(0, 122, 255, 0.42); }
            100% { transform: translate(-50%, -50%) scale(1); }
          }
        `;
        parent.appendChild(style);
      }
    }
  };

  const ensureIndicator = (): HTMLDivElement | null => {
    const doc = win.document;
    if (!doc?.documentElement || typeof doc.createElement !== 'function') return null;

    if (indicatorEl && indicatorEl.isConnected) {
      return indicatorEl;
    }

    const existing =
      typeof doc.getElementById === 'function' ? doc.getElementById(TOUCH_INDICATOR_ID) : null;
    if (existing) {
      indicatorEl = existing as HTMLDivElement;
      return indicatorEl;
    }

    const el = doc.createElement('div');
    el.id = TOUCH_INDICATOR_ID;
    el.setAttribute('data-state', 'idle');
    el.innerHTML =
      '<div class="mg-touch-dot"></div>' +
      '<svg class="mg-touch-ring" viewBox="0 0 44 44" aria-hidden="true">' +
      '<circle class="mg-touch-ring-progress" cx="22" cy="22" r="18" fill="none" stroke="rgba(0,122,255,0.92)" stroke-width="2.5" stroke-linecap="round"/>' +
      '</svg>';
    doc.documentElement.appendChild(el);
    indicatorEl = el;
    return el;
  };

  const showIndicator = (x: number, y: number, state: 'holding' | 'dragging' | 'longpress') => {
    const el = ensureIndicator();
    if (!el) return;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    if (state === 'holding') {
      el.setAttribute('data-state', 'idle');
      void el.offsetWidth;
    }
    el.setAttribute('data-state', state);
  };

  const moveIndicator = (x: number, y: number) => {
    if (!indicatorEl) return;
    indicatorEl.style.left = `${x}px`;
    indicatorEl.style.top = `${y}px`;
  };

  const hideIndicator = () => {
    if (!indicatorEl) return;
    indicatorEl.setAttribute('data-state', 'idle');
  };

  const syncOnTouchStart = () => {
    if (mode === 'touch') {
      if (!('ontouchstart' in win)) {
        try {
          Object.defineProperty(win, 'ontouchstart', {
            value: null,
            configurable: true,
            writable: true,
            enumerable: true,
          });
          didDefineOnTouchStart = true;
        } catch {
          // Ignore non-extensible window.
        }
      }
    } else if (didDefineOnTouchStart) {
      const record = win as unknown as Record<string, unknown>;
      if (record.ontouchstart === null) {
        try {
          delete record.ontouchstart;
        } catch {
          // Ignore delete failure.
        }
      }
      didDefineOnTouchStart = false;
    }
  };

  const syncDomMode = () => {
    syncOnTouchStart();
    ensureTouchStyle();
    if (mode === 'mouse') {
      hideIndicator();
    }
  };

  syncDomMode();

  // 4. Synthetic event builders
  const dispatchSynthetic = (target: EventTarget, ev: Event): boolean => {
    syntheticEvents.add(ev);
    return target.dispatchEvent(ev);
  };

  const dispatchTouchPointerEvent = (
    type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
    target: EventTarget,
    coords: {
      clientX: number;
      clientY: number;
      screenX: number;
      screenY: number;
    }
  ): boolean => {
    const PointerCtor = (win as unknown as { PointerEvent?: typeof PointerEvent }).PointerEvent;
    if (typeof PointerCtor !== 'function') return false;

    const isEnd = type === 'pointerup' || type === 'pointercancel';
    const ev = new PointerCtor(type, {
      bubbles: true,
      cancelable: type !== 'pointercancel',
      composed: true,
      view: win,
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      width: 23,
      height: 23,
      pressure: isEnd ? 0 : 0.5,
      button: type === 'pointermove' ? -1 : 0,
      buttons: isEnd ? 0 : 1,
      clientX: coords.clientX,
      clientY: coords.clientY,
      screenX: coords.screenX,
      screenY: coords.screenY,
    });

    return !dispatchSynthetic(target, ev);
  };

  const dispatchTouchEvent = (
    type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel',
    target: EventTarget,
    identifier: number,
    coords: {
      clientX: number;
      clientY: number;
      screenX: number;
      screenY: number;
    }
  ): boolean => {
    const TouchCtor = (win as unknown as { Touch?: typeof Touch }).Touch;
    const TouchEventCtor = (win as unknown as { TouchEvent?: typeof TouchEvent }).TouchEvent;
    if (typeof TouchCtor !== 'function' || typeof TouchEventCtor !== 'function') {
      return false;
    }

    const scrollX = typeof win.scrollX === 'number' ? win.scrollX : 0;
    const scrollY = typeof win.scrollY === 'number' ? win.scrollY : 0;

    const touch = new TouchCtor({
      identifier,
      target,
      clientX: coords.clientX,
      clientY: coords.clientY,
      pageX: coords.clientX + scrollX,
      pageY: coords.clientY + scrollY,
      screenX: coords.screenX,
      screenY: coords.screenY,
      radiusX: 11.5,
      radiusY: 11.5,
      rotationAngle: 0,
      force: type === 'touchend' || type === 'touchcancel' ? 0 : 0.5,
    });

    const activeList = type === 'touchend' || type === 'touchcancel' ? [] : [touch];
    const ev = new TouchEventCtor(type, {
      bubbles: true,
      cancelable: type !== 'touchcancel',
      composed: true,
      view: win,
      touches: activeList,
      targetTouches: activeList,
      changedTouches: [touch],
    });

    return !dispatchSynthetic(target, ev);
  };

  const dispatchContextMenu = (
    target: EventTarget,
    coords: { clientX: number; clientY: number; screenX: number; screenY: number }
  ): void => {
    const MouseCtor = (win as unknown as { MouseEvent?: typeof MouseEvent }).MouseEvent;
    if (typeof MouseCtor !== 'function') return;

    const ev = new MouseCtor('contextmenu', {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: win,
      button: 2,
      buttons: 0,
      clientX: coords.clientX,
      clientY: coords.clientY,
      screenX: coords.screenX,
      screenY: coords.screenY,
    });

    dispatchSynthetic(target, ev);
  };

  const clearLongPressTimer = (gesture: ActiveGesture) => {
    if (gesture.longPressTimer !== null) {
      win.clearTimeout(gesture.longPressTimer);
      gesture.longPressTimer = null;
    }
  };

  const releaseCapture = (gesture: ActiveGesture) => {
    if (
      gesture.capturedElement &&
      typeof gesture.capturedElement.releasePointerCapture === 'function'
    ) {
      try {
        gesture.capturedElement.releasePointerCapture(gesture.pointerId);
      } catch {
        // Ignore capture release errors on detached elements.
      }
    }
    gesture.capturedElement = null;
  };

  const cancelActiveGesture = () => {
    if (!activeGesture) return;
    const gesture = activeGesture;
    activeGesture = null;

    clearLongPressTimer(gesture);
    hideIndicator();
    releaseCapture(gesture);

    const coords = {
      clientX: gesture.lastX,
      clientY: gesture.lastY,
      screenX: gesture.lastScreenX,
      screenY: gesture.lastScreenY,
    };
    dispatchTouchPointerEvent('pointercancel', gesture.target, coords);
    dispatchTouchEvent('touchcancel', gesture.target, gesture.touchIdentifier, coords);
  };

  // 5. Capture-phase input translation handlers
  const onPointerDown = (rawEvent: Event) => {
    if (syntheticEvents.has(rawEvent) || mode !== 'touch') return;
    const event = rawEvent as PointerEvent;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;

    event.stopImmediatePropagation();

    if (activeGesture) {
      cancelActiveGesture();
    }

    const target = event.target ?? win.document?.documentElement ?? win;
    const gesture: ActiveGesture = {
      pointerId: event.pointerId,
      touchIdentifier: nextTouchId++,
      target,
      capturedElement: null,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      lastScreenX: event.screenX,
      lastScreenY: event.screenY,
      didDrag: false,
      didLongPress: false,
      pointerDownPrevented: false,
      touchStartPrevented: false,
      longPressTimer: null,
    };

    const captureTarget = target as Element | null;
    if (captureTarget && typeof captureTarget.setPointerCapture === 'function') {
      try {
        captureTarget.setPointerCapture(event.pointerId);
        gesture.capturedElement = captureTarget;
      } catch {
        // Ignore targets that cannot hold pointer capture.
      }
    }

    activeGesture = gesture;
    showIndicator(event.clientX, event.clientY, 'holding');

    const coords = {
      clientX: event.clientX,
      clientY: event.clientY,
      screenX: event.screenX,
      screenY: event.screenY,
    };

    gesture.pointerDownPrevented = dispatchTouchPointerEvent('pointerdown', target, coords);
    gesture.touchStartPrevented = dispatchTouchEvent(
      'touchstart',
      target,
      gesture.touchIdentifier,
      coords
    );

    gesture.longPressTimer = win.setTimeout(() => {
      if (destroyed || activeGesture !== gesture || gesture.didDrag) return;
      gesture.longPressTimer = null;
      gesture.didLongPress = true;
      showIndicator(gesture.lastX, gesture.lastY, 'longpress');

      if (!gesture.touchStartPrevented) {
        dispatchContextMenu(gesture.target, {
          clientX: gesture.lastX,
          clientY: gesture.lastY,
          screenX: gesture.lastScreenX,
          screenY: gesture.lastScreenY,
        });
      }
    }, LONG_PRESS_DURATION_MS);
  };

  const onMouseDown = (rawEvent: Event) => {
    if (syntheticEvents.has(rawEvent) || mode !== 'touch') return;
    const event = rawEvent as MouseEvent;
    if (event.button !== 0 || !activeGesture) return;

    if (!isNativeFormControl(event.target) && !isNativeFormControl(activeGesture.target)) {
      event.preventDefault();
    }
    event.stopImmediatePropagation();
  };

  const onPointerMove = (rawEvent: Event) => {
    if (syntheticEvents.has(rawEvent) || mode !== 'touch') return;
    const event = rawEvent as PointerEvent;
    if (event.pointerType !== 'mouse') return;

    event.stopImmediatePropagation();

    const gesture = activeGesture;
    if (!gesture) return;

    const totalDist = Math.hypot(
      event.clientX - gesture.startX,
      event.clientY - gesture.startY
    );

    if (!gesture.didDrag && totalDist < TOUCH_JITTER_SLOP_PX) {
      return;
    }

    const stepX = event.clientX - gesture.lastX;
    const stepY = event.clientY - gesture.lastY;
    gesture.lastX = event.clientX;
    gesture.lastY = event.clientY;
    gesture.lastScreenX = event.screenX;
    gesture.lastScreenY = event.screenY;

    if (!gesture.didDrag && totalDist >= TOUCH_SCROLL_SLOP_PX) {
      gesture.didDrag = true;
      clearLongPressTimer(gesture);
      showIndicator(event.clientX, event.clientY, 'dragging');
      try {
        win.getSelection?.()?.removeAllRanges();
      } catch {
        // Ignore selection errors.
      }
    } else {
      moveIndicator(event.clientX, event.clientY);
    }

    const coords = {
      clientX: event.clientX,
      clientY: event.clientY,
      screenX: event.screenX,
      screenY: event.screenY,
    };

    const pointerMovePrevented = dispatchTouchPointerEvent('pointermove', gesture.target, coords);
    const touchMovePrevented = dispatchTouchEvent(
      'touchmove',
      gesture.target,
      gesture.touchIdentifier,
      coords
    );

    if (
      gesture.didDrag &&
      !gesture.touchStartPrevented &&
      !gesture.pointerDownPrevented &&
      !pointerMovePrevented &&
      !touchMovePrevented
    ) {
      scrollTouchTarget(win, gesture.target, -stepX, -stepY);
    }
  };

  const onPointerUp = (rawEvent: Event) => {
    if (syntheticEvents.has(rawEvent) || mode !== 'touch') return;
    const event = rawEvent as PointerEvent;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;

    const gesture = activeGesture;
    if (!gesture) return;

    event.stopImmediatePropagation();
    activeGesture = null;

    clearLongPressTimer(gesture);
    hideIndicator();
    releaseCapture(gesture);

    const coords = {
      clientX: event.clientX,
      clientY: event.clientY,
      screenX: event.screenX,
      screenY: event.screenY,
    };

    dispatchTouchPointerEvent('pointerup', gesture.target, coords);
    const touchEndPrevented = dispatchTouchEvent(
      'touchend',
      gesture.target,
      gesture.touchIdentifier,
      coords
    );

    const shouldSuppressClick =
      gesture.didDrag ||
      gesture.didLongPress ||
      gesture.touchStartPrevented ||
      touchEndPrevented ||
      gesture.pointerDownPrevented;

    if (shouldSuppressClick) {
      suppressNextClickUntil = Date.now() + 400;
    }
  };

  const onPointerCancel = (rawEvent: Event) => {
    if (syntheticEvents.has(rawEvent) || mode !== 'touch') return;
    const event = rawEvent as PointerEvent;
    if (event.pointerType !== 'mouse' || !activeGesture) return;

    event.stopImmediatePropagation();
    cancelActiveGesture();
  };

  const onHoverSuppression = (rawEvent: Event) => {
    if (syntheticEvents.has(rawEvent) || mode !== 'touch') return;
    const event = rawEvent as PointerEvent;
    if (event.pointerType && event.pointerType !== 'mouse') return;
    event.stopImmediatePropagation();
  };

  const onMouseMoveSuppression = (rawEvent: Event) => {
    if (syntheticEvents.has(rawEvent) || mode !== 'touch') return;
    rawEvent.stopImmediatePropagation();
  };

  const onMouseUp = (rawEvent: Event) => {
    if (syntheticEvents.has(rawEvent) || mode !== 'touch') return;
    if (activeGesture !== null || Date.now() <= suppressNextClickUntil) {
      rawEvent.stopImmediatePropagation();
    }
  };

  const onClickCapture = (rawEvent: Event) => {
    if (syntheticEvents.has(rawEvent) || mode !== 'touch') return;
    if (Date.now() <= suppressNextClickUntil) {
      suppressNextClickUntil = 0;
      rawEvent.preventDefault();
      rawEvent.stopImmediatePropagation();
    }
  };

  const onWindowBlur = (rawEvent: Event) => {
    if (mode !== 'touch' || !activeGesture) return;
    if (rawEvent.target !== win) return;
    cancelActiveGesture();
  };

  const captureOpts = { capture: true } as const;
  win.addEventListener('pointerdown', onPointerDown, captureOpts);
  win.addEventListener('mousedown', onMouseDown, captureOpts);
  win.addEventListener('pointermove', onPointerMove, captureOpts);
  win.addEventListener('pointerup', onPointerUp, captureOpts);
  win.addEventListener('pointercancel', onPointerCancel, captureOpts);
  win.addEventListener('pointerover', onHoverSuppression, captureOpts);
  win.addEventListener('pointerenter', onHoverSuppression, captureOpts);
  win.addEventListener('pointerout', onHoverSuppression, captureOpts);
  win.addEventListener('pointerleave', onHoverSuppression, captureOpts);
  win.addEventListener('mousemove', onMouseMoveSuppression, captureOpts);
  win.addEventListener('mouseup', onMouseUp, captureOpts);
  win.addEventListener('click', onClickCapture, captureOpts);
  win.addEventListener('blur', onWindowBlur);

  return {
    getMode: () => mode,
    setMode: (nextMode: EmulatedInputMode) => {
      if (destroyed) return;
      if (mode === nextMode) {
        syncDomMode();
        return;
      }

      if (activeGesture) {
        cancelActiveGesture();
      }
      suppressNextClickUntil = 0;
      mode = nextMode;
      syncDomMode();
      notifyMediaQueries();
    },
    destroy: () => {
      if (destroyed) return;
      destroyed = true;

      if (activeGesture) {
        cancelActiveGesture();
      }
      suppressNextClickUntil = 0;

      win.removeEventListener('pointerdown', onPointerDown, captureOpts);
      win.removeEventListener('mousedown', onMouseDown, captureOpts);
      win.removeEventListener('pointermove', onPointerMove, captureOpts);
      win.removeEventListener('pointerup', onPointerUp, captureOpts);
      win.removeEventListener('pointercancel', onPointerCancel, captureOpts);
      win.removeEventListener('pointerover', onHoverSuppression, captureOpts);
      win.removeEventListener('pointerenter', onHoverSuppression, captureOpts);
      win.removeEventListener('pointerout', onHoverSuppression, captureOpts);
      win.removeEventListener('pointerleave', onHoverSuppression, captureOpts);
      win.removeEventListener('mousemove', onMouseMoveSuppression, captureOpts);
      win.removeEventListener('mouseup', onMouseUp, captureOpts);
      win.removeEventListener('click', onClickCapture, captureOpts);
      win.removeEventListener('blur', onWindowBlur);

      mode = 'mouse';
      syncDomMode();
      notifyMediaQueries();
      trackedMqls.clear();

      if (nav) {
        try {
          if (originalMaxTouchDescriptor) {
            Object.defineProperty(nav, 'maxTouchPoints', originalMaxTouchDescriptor);
          } else {
            delete (nav as unknown as Record<string, unknown>).maxTouchPoints;
          }
        } catch {
          // Ignore restore errors.
        }
      }

      if (nativeMatchMedia) {
        try {
          (win as { matchMedia: Window['matchMedia'] }).matchMedia = nativeMatchMedia;
        } catch {
          // Ignore restore errors.
        }
      }

      indicatorEl?.remove?.();
      indicatorEl = null;
      win.document?.getElementById?.(TOUCH_STYLE_ID)?.remove?.();
    },
  };
}
