import {
  type BrandVariants,
  createDarkTheme,
  createLightTheme,
  type Theme,
} from '@fluentui/react-components';
import { useSyncExternalStore } from 'react';

/**
 * The only place colour literals are allowed. Everything else uses Fluent `tokens`.
 * A QR code stays dark on light in every theme, or phone cameras can't read it.
 */
export const qrColors = { dark: '#000000ff', light: '#ffffffff' } as const;

export const ACCENTS = {
  sky: { label: 'Sky', hue: 206, saturation: 85 },
  teal: { label: 'Teal', hue: 178, saturation: 70 },
  violet: { label: 'Violet', hue: 262, saturation: 70 },
  sunset: { label: 'Sunset', hue: 18, saturation: 85 },
} as const;
export type Accent = keyof typeof ACCENTS;
export const ACCENT_LIST: readonly Accent[] = ['sky', 'teal', 'violet', 'sunset'];
export type Mode = 'system' | 'light' | 'dark';

/** A 16-step Fluent brand ramp, dark to light, from one hue. */
function ramp(accent: Accent): BrandVariants {
  const { hue, saturation } = ACCENTS[accent];
  const c = (index: number) =>
    `hsl(${String(hue)} ${String(saturation)}% ${(8 + (index * 84) / 15).toFixed(1)}%)`;
  return {
    10: c(0),
    20: c(1),
    30: c(2),
    40: c(3),
    50: c(4),
    60: c(5),
    70: c(6),
    80: c(7),
    90: c(8),
    100: c(9),
    110: c(10),
    120: c(11),
    130: c(12),
    140: c(13),
    150: c(14),
    160: c(15),
  };
}

/** The swatch colour shown for an accent in the picker. */
export const accentSwatch = (accent: Accent) => ramp(accent)[80];

export function buildTheme(accent: Accent, dark: boolean): Theme {
  const brand = ramp(accent);
  if (!dark) return createLightTheme(brand);
  const theme = createDarkTheme(brand);
  // Fluent's recommended tweak: brighter brand foregrounds read better on dark surfaces.
  theme.colorBrandForeground1 = brand[110];
  theme.colorBrandForeground2 = brand[120];
  return theme;
}

/** The person's appearance choice, kept in localStorage and shared by every component. */
type Appearance = { mode: Mode; accent: Accent };
const KEY = 'appearance';
const isMode = (value: unknown): value is Mode =>
  value === 'system' || value === 'light' || value === 'dark';
const isAccent = (value: unknown): value is Accent =>
  ACCENT_LIST.some((accent) => accent === value);

function load(): Appearance {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const mode = typeof saved === 'object' && saved !== null && 'mode' in saved ? saved.mode : null;
    const accent =
      typeof saved === 'object' && saved !== null && 'accent' in saved ? saved.accent : null;
    return {
      mode: isMode(mode) ? mode : 'system',
      accent: isAccent(accent) ? accent : 'sky',
    };
  } catch {
    return { mode: 'system', accent: 'sky' };
  }
}

let appearance = load();
const listeners = new Set<() => void>();

export function setAppearance(change: Partial<Appearance>) {
  appearance = { ...appearance, ...change };
  localStorage.setItem(KEY, JSON.stringify(appearance));
  for (const listener of listeners) listener();
}

export function useAppearance(): Appearance {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => appearance,
  );
}
