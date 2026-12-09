import { describe, expect, it } from 'vitest';
import {
  extractWorkbenchTargetUrl,
  formatDisplayHost,
  isSimulatableUrl,
  normalizeUrl,
} from '../src/shared/url';

describe('url helpers', () => {
  it('normalizes local hosts and ports to http://', () => {
    expect(normalizeUrl('localhost:3000')).toBe('http://localhost:3000');
    expect(normalizeUrl('  localhost:5173/dashboard?tab=1  ')).toBe(
      'http://localhost:5173/dashboard?tab=1'
    );
    expect(normalizeUrl('127.0.0.1:8080')).toBe('http://127.0.0.1:8080');
    expect(normalizeUrl('192.168.1.42:4000')).toBe('http://192.168.1.42:4000');
    expect(normalizeUrl('myapp.local')).toBe('http://myapp.local');
    expect(normalizeUrl('::1')).toBe('http://[::1]');
  });

  it('normalizes public bare domains to https://', () => {
    expect(normalizeUrl('example.com')).toBe('https://example.com');
    expect(normalizeUrl('docs.github.com/en')).toBe('https://docs.github.com/en');
  });

  it('preserves explicit http and https schemes', () => {
    expect(normalizeUrl('http://example.com')).toBe('http://example.com');
    expect(normalizeUrl('https://localhost:3000')).toBe('https://localhost:3000');
    expect(normalizeUrl('')).toBe('');
    expect(normalizeUrl('   ')).toBe('');
  });

  it('validates simulatable http/https URLs only', () => {
    expect(isSimulatableUrl('http://localhost:3000')).toBe(true);
    expect(isSimulatableUrl('https://github.com')).toBe(true);
    expect(isSimulatableUrl('chrome://extensions')).toBe(false);
    expect(isSimulatableUrl('chrome-extension://abc/workbench.html')).toBe(false);
    expect(isSimulatableUrl('about:blank')).toBe(false);
    expect(isSimulatableUrl(undefined)).toBe(false);
    expect(isSimulatableUrl('')).toBe(false);
  });

  it('extracts valid target URLs from workbench query strings', () => {
    expect(
      extractWorkbenchTargetUrl(
        'chrome-extension://id/workbench.html?mode=multi&url=https%3A%2F%2Fexample.com%2Fapp'
      )
    ).toBe('https://example.com/app');

    expect(
      extractWorkbenchTargetUrl(
        'chrome-extension://id/workbench.html?url=chrome%3A%2F%2Fsettings'
      )
    ).toBe('');

    expect(extractWorkbenchTargetUrl('not-a-url')).toBe('');
  });

  it('formats compact host display strings', () => {
    expect(formatDisplayHost('https://example.com/')).toBe('example.com');
    expect(formatDisplayHost('http://localhost:3000/login')).toBe('localhost:3000/login');
  });
});
