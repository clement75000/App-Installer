/** Setup guide for the download token, opened from Settings. */
export const TOKEN_HELP_URL =
  'https://github.com/clement75000/App-Installer/blob/main/docs/installer-token.md';

/** Ko-fi page linked from the About page. */
export const KOFI_USERNAME = 'clement76774';

export const KOFI_URL = `https://ko-fi.com/${KOFI_USERNAME}`;

/** Source code of the installer. */
export const PROJECT_URL = 'https://github.com/clement75000/App-Installer';

/** The newest installer, to download by hand. */
export const RELEASES_URL = `${PROJECT_URL}/releases/latest`;

/**
 * The link normalised, if it is one the main process may hand to the default browser: http or
 * https only, never file:, ms-settings: or another protocol handler. Undefined otherwise.
 */
export function webUrl(url: string): string | undefined {
  if (!URL.canParse(url)) return undefined;
  const parsed = new URL(url);
  return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : undefined;
}
