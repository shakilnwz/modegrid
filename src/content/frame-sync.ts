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

  const scheduleChecks = (): void => {
    queueMicrotask(() => reportUrl());
    window.setTimeout(() => reportUrl(), 0);
    window.setTimeout(() => reportUrl(), 60);
  };

  reportUrl(true);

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

  const pollTimer = window.setInterval(() => {
    reportUrl();
  }, 150);

  window.addEventListener('pagehide', () => {
    window.clearInterval(pollTimer);
  });

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.origin !== extensionOrigin || event.source !== window.parent) return;
    const data = event.data as { type?: unknown; url?: unknown } | null;
    if (!data || data.type !== 'MODEGRID_NAVIGATE' || typeof data.url !== 'string') return;
    if (!isHttpUrl(data.url)) return;

    if (window.location.href !== data.url) {
      lastReportedUrl = data.url;
      window.location.assign(data.url);
    }
  });
})();
