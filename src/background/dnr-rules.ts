export const STRIPPED_FRAME_HEADERS = [
  'x-frame-options',
  'frame-options',
  'content-security-policy',
] as const;

export function ruleIdForTab(tabId: number): number {
  const normalized = Math.trunc(tabId);
  return normalized >= 1 ? normalized : 1;
}

/**
 * Builds a tab-scoped session DNR rule that strips framing restrictions
 * only for sub_frame requests inside the specified workbench tab.
 */
export function buildFrameBypassRule(tabId: number): chrome.declarativeNetRequest.Rule {
  return {
    id: ruleIdForTab(tabId),
    priority: 1,
    action: {
      type: 'modifyHeaders' as chrome.declarativeNetRequest.RuleActionType,
      responseHeaders: STRIPPED_FRAME_HEADERS.map((header) => ({
        header,
        operation: 'remove' as chrome.declarativeNetRequest.HeaderOperation,
      })),
    },
    condition: {
      tabIds: [tabId],
      resourceTypes: ['sub_frame' as chrome.declarativeNetRequest.ResourceType],
    },
  };
}

export async function enableFrameBypassForTab(tabId: number): Promise<void> {
  const rule = buildFrameBypassRule(tabId);
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [rule.id],
    addRules: [rule],
  });
}

export async function disableFrameBypassForTab(tabId: number): Promise<void> {
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [ruleIdForTab(tabId)],
  });
}
