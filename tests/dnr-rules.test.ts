import { describe, expect, it } from 'vitest';
import {
  buildFrameBypassRule,
  ruleIdForTab,
  STRIPPED_FRAME_HEADERS,
} from '../src/background/dnr-rules';

describe('DNR frame bypass rules', () => {
  it('generates a positive rule ID per tab', () => {
    expect(ruleIdForTab(42)).toBe(42);
    expect(ruleIdForTab(0)).toBe(1);
    expect(ruleIdForTab(-5)).toBe(1);
  });

  it('builds a tab-scoped sub_frame modifyHeaders rule removing framing blockers', () => {
    const rule = buildFrameBypassRule(17);

    expect(rule.id).toBe(17);
    expect(rule.priority).toBe(1);
    expect(rule.condition.tabIds).toEqual([17]);
    expect(rule.condition.resourceTypes).toEqual(['sub_frame']);
    expect(rule.action.type).toBe('modifyHeaders');

    const headers = rule.action.responseHeaders ?? [];
    expect(headers.map((h) => h.header)).toEqual([...STRIPPED_FRAME_HEADERS]);
    expect(headers.every((h) => h.operation === 'remove')).toBe(true);
  });
});
