import type { RuntimeMessage } from '../shared/messages';
import { extractWorkbenchTargetUrl, isSimulatableUrl } from '../shared/url';
import { disableFrameBypassForTab, enableFrameBypassForTab } from './dnr-rules';

function getWorkbenchBaseUrl(): string {
  return chrome.runtime.getURL('workbench.html');
}

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;

  const workbenchBase = getWorkbenchBaseUrl();
  if (tab.url?.startsWith(workbenchBase)) {
    const targetUrl = extractWorkbenchTargetUrl(tab.url);
    await disableFrameBypassForTab(tab.id);
    if (isSimulatableUrl(targetUrl)) {
      await chrome.tabs.update(tab.id, { url: targetUrl });
    }
    return;
  }

  // Enable tab-scoped framing bypass before navigating to the workbench so initial iframes never race.
  await enableFrameBypassForTab(tab.id);

  const params = new URLSearchParams();
  if (isSimulatableUrl(tab.url)) {
    params.set('url', tab.url!);
  }

  const query = params.toString();
  await chrome.tabs.update(tab.id, {
    url: query ? `${workbenchBase}?${query}` : workbenchBase,
  });
});

chrome.runtime.onMessage.addListener((message: RuntimeMessage, sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') {
    return false;
  }

  if (message.type === 'MODEGRID_REGISTER_TAB') {
    const tabId = sender.tab?.id;
    if (!tabId) {
      sendResponse({ ok: false });
      return false;
    }

    enableFrameBypassForTab(tabId)
      .then(() => sendResponse({ ok: true, tabId }))
      .catch(() => sendResponse({ ok: false, tabId }));
    return true;
  }

  if (message.type === 'MODEGRID_EXIT_TO_URL') {
    const tabId = sender.tab?.id;
    if (!tabId || !isSimulatableUrl(message.url)) {
      sendResponse({ ok: false });
      return false;
    }

    disableFrameBypassForTab(tabId)
      .then(() => chrome.tabs.update(tabId, { url: message.url }))
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  return false;
});

chrome.tabs.onRemoved.addListener((tabId) => {
  void disableFrameBypassForTab(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url && !changeInfo.url.startsWith(getWorkbenchBaseUrl())) {
    void disableFrameBypassForTab(tabId);
  }
});
