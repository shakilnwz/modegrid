(() => {
  if (typeof chrome === 'undefined' || !chrome.runtime?.getURL) return;

  const extensionOrigin = chrome.runtime.getURL('').replace(/\/$/, '');
  const ancestors = window.location.ancestorOrigins;
  const isDirectModeGridFrame =
    window.self !== window.top &&
    window.parent === window.top &&
    Boolean(ancestors && ancestors.length === 1 && ancestors[0] === extensionOrigin);

  if (!isDirectModeGridFrame) return;

  const isHttpUrl = (url: string): boolean =>
    url.startsWith('http://') || url.startsWith('https://');

  let lastReportedUrl = '';
  let lastReportedTitle = '';

  const reportUrl = (force = false): void => {
    const currentUrl = window.location.href;
    if (!isHttpUrl(currentUrl)) return;
    if (!force && currentUrl === lastReportedUrl) return;

    lastReportedUrl = currentUrl;
    try {
      window.parent.postMessage(
        { type: 'MODEGRID_FRAME_URL', url: currentUrl },
        extensionOrigin
      );
    } catch {
      // Ignore postMessage failures when the parent window is tearing down.
    }
  };

  const reportTitle = (force = false): void => {
    const currentTitle = document.title;
    if (!force && currentTitle === lastReportedTitle) return;
    if (force && !currentTitle) return;

    lastReportedTitle = currentTitle;
    try {
      window.parent.postMessage(
        { type: 'MODEGRID_FRAME_TITLE', title: currentTitle },
        extensionOrigin
      );
    } catch {
      // Ignore postMessage failures when the parent window is tearing down.
    }
  };

  const scheduleChecks = (): void => {
    queueMicrotask(() => {
      reportUrl();
      reportTitle();
    });
    window.setTimeout(() => {
      reportUrl();
      reportTitle();
    }, 0);
    window.setTimeout(() => {
      reportUrl();
      reportTitle();
    }, 60);
  };

  reportUrl(true);
  reportTitle(true);

  const nav = (window as Window & { navigation?: EventTarget }).navigation;
  nav?.addEventListener('currententrychange', () => {
    reportUrl();
  });

  window.addEventListener('popstate', () => {
    reportUrl();
  });

  window.addEventListener('hashchange', () => {
    reportUrl();
  });

  document.addEventListener(
    'click',
    () => {
      scheduleChecks();
    },
    true
  );

  document.addEventListener(
    'keydown',
    (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        scheduleChecks();
      }
    },
    true
  );

  let headObserver: MutationObserver | null = null;
  const attachTitleObserver = (): void => {
    if (headObserver || !document.head) return;
    headObserver = new MutationObserver(() => {
      reportTitle();
    });
    headObserver.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  };

  attachTitleObserver();
  document.addEventListener('DOMContentLoaded', () => {
    attachTitleObserver();
    reportTitle();
  });
  window.addEventListener('load', () => {
    reportTitle();
  });

  const pollTimer = window.setInterval(() => {
    reportUrl();
    reportTitle();
  }, 150);

  window.addEventListener('pagehide', () => {
    window.clearInterval(pollTimer);
    headObserver?.disconnect();
    headObserver = null;
  });

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.origin !== extensionOrigin || event.source !== window.parent) return;
    const data = event.data as {
      type?: unknown;
      url?: unknown;
      inputMode?: unknown;
    } | null;
    if (!data) return;

    if (data.type === 'MODEGRID_NAVIGATE' && typeof data.url === 'string') {
      if (!isHttpUrl(data.url)) return;

      if (window.location.href !== data.url) {
        lastReportedUrl = data.url;
        window.location.assign(data.url);
      }
      return;
    }

    if (
      data.type === 'MODEGRID_SET_INPUT_MODE' &&
      (data.inputMode === 'touch' || data.inputMode === 'mouse')
    ) {
      document.documentElement?.setAttribute('data-modegrid-input', data.inputMode);
      window.dispatchEvent(
        new CustomEvent('modegrid:input-mode', { detail: data.inputMode })
      );
    }
  });
})();
