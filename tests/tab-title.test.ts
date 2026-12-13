import { describe, expect, it } from 'vitest';
import {
  MAX_TAB_NAME_LENGTH,
  extractWorkbenchTabName,
  formatDocumentTitle,
  sanitizeTabName,
} from '../src/shared/tab-title';

describe('tab title helpers', () => {
  it('sanitizes whitespace and clamps length to MAX_TAB_NAME_LENGTH', () => {
    expect(sanitizeTabName('  Checkout   Flow \n  v2  ')).toBe('Checkout Flow v2');
    expect(sanitizeTabName('   ')).toBe('');

    const longName = 'a'.repeat(MAX_TAB_NAME_LENGTH + 25);
    expect(sanitizeTabName(longName)).toHaveLength(MAX_TAB_NAME_LENGTH);
  });

  it('extracts and sanitizes ?name= from workbench URL', () => {
    expect(
      extractWorkbenchTabName(
        'chrome-extension://abc/workbench.html?url=http%3A%2F%2Flocalhost%3A3000&name=%20Auth%20%20Tests%20'
      )
    ).toBe('Auth Tests');
    expect(extractWorkbenchTabName('chrome-extension://abc/workbench.html?url=http://localhost:3000')).toBe('');
    expect(extractWorkbenchTabName('not a valid url')).toBe('');
  });

  it('formats document title across custom name, page title, host, and default fallback', () => {
    expect(
      formatDocumentTitle({
        customTabName: 'Checkout QA',
        pageTitle: 'Acme Store',
        activeUrl: 'http://localhost:3000/cart',
      })
    ).toBe('Checkout QA · ModeGrid');

    expect(
      formatDocumentTitle({
        customTabName: '',
        pageTitle: 'Acme Store — Cart',
        activeUrl: 'http://localhost:3000/cart',
      })
    ).toBe('Acme Store — Cart · ModeGrid');

    expect(
      formatDocumentTitle({
        customTabName: '   ',
        pageTitle: '',
        activeUrl: 'http://localhost:3000/cart',
      })
    ).toBe('localhost:3000/cart · ModeGrid');

    expect(
      formatDocumentTitle({
        customTabName: '',
        pageTitle: '',
        activeUrl: '',
      })
    ).toBe('ModeGrid');
  });
});
