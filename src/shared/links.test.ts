import { describe, expect, it } from 'vitest';
import { KOFI_URL, PROJECT_URL, TOKEN_HELP_URL, webUrl } from './links.ts';

describe('links', () => {
  it('are https URLs, the only kind the main process opens', () => {
    for (const url of [KOFI_URL, PROJECT_URL, TOKEN_HELP_URL]) {
      expect(new URL(url).protocol).toBe('https:');
      expect(webUrl(url)).toBe(url);
    }
  });

  it('lets only http and https links reach the browser', () => {
    expect(webUrl('http://localhost:4380/')).toBe('http://localhost:4380/');
    expect(webUrl('file:///C:/Windows/System32/calc.exe')).toBeUndefined();
    expect(webUrl('ms-settings:privacy')).toBeUndefined();
    expect(webUrl('javascript:alert(1)')).toBeUndefined();
    expect(webUrl('not a url')).toBeUndefined();
  });

  it('points the support link at Ko-fi', () => {
    expect(new URL(KOFI_URL).hostname).toBe('ko-fi.com');
  });
});
