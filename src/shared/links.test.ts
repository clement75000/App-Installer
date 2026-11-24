import { describe, expect, it } from 'vitest';
import { KOFI_URL, PROJECT_URL, TOKEN_HELP_URL } from './links.ts';

describe('links', () => {
  it('are https URLs, the only kind the main process opens', () => {
    for (const url of [KOFI_URL, PROJECT_URL, TOKEN_HELP_URL]) {
      expect(new URL(url).protocol).toBe('https:');
    }
  });

  it('points the support link at Ko-fi', () => {
    expect(new URL(KOFI_URL).hostname).toBe('ko-fi.com');
  });
});
