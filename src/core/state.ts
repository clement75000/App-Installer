import { z } from 'zod';
import { appBuildSchema, channelSchema, type Channel } from './releases.ts';

/** The only app before the catalog; its old flat settings are moved under this id. */
export const LEGACY_APP_ID = 'remote-cockpit';

export const appSettingsSchema = z.object({
  channel: channelSchema.default('stable'),
  /** Unset: the app's default port. */
  port: z.number().int().min(1024).max(65_535).optional(),
  /** Reachable from other devices on the local network, or from this PC only. */
  lanAccess: z.boolean().default(true),
});
export type StoredAppSettings = z.infer<typeof appSettingsSchema>;

/** One app's settings with defaults filled in. */
export interface AppSettings {
  channel: Channel;
  port: number;
  lanAccess: boolean;
}

const recordSchema = z.record(z.string(), z.unknown());

/** Settings written before the catalog had `channel`, `port` and `lanAccess` at the top. */
export function migrateSettings(raw: unknown): unknown {
  const parsed = recordSchema.safeParse(raw);
  if (!parsed.success || 'apps' in parsed.data) return raw;
  const { channel, port, lanAccess, ...rest } = parsed.data;
  if (channel === undefined && port === undefined && lanAccess === undefined) return raw;
  return { ...rest, apps: { [LEGACY_APP_ID]: { channel, port, lanAccess } } };
}

/** Installer settings, stored as JSON in the installer's data folder. */
export const settingsSchema = z.preprocess(
  migrateSettings,
  z.object({
    /** App shown when the installer opens. */
    selectedApp: z.string().optional(),
    /** MSFS Community folder chosen by hand; detected from UserCfg.opt when unset. */
    communityFolder: z.string().min(1).optional(),
    apps: z.record(z.string(), appSettingsSchema).default({}),
  }),
);
export type Settings = z.infer<typeof settingsSchema>;

export const defaultSettings: Settings = settingsSchema.parse({});

export function resolveAppSettings(
  settings: Settings,
  appId: string,
  defaultPort: number,
): AppSettings {
  const stored = settings.apps[appId] ?? appSettingsSchema.parse({});
  return { channel: stored.channel, port: stored.port ?? defaultPort, lanAccess: stored.lanAccess };
}

/** What is installed: the active build and the one before it, kept for rollback. */
export const installStateSchema = z.object({
  current: appBuildSchema.optional(),
  previous: appBuildSchema.optional(),
});
export type InstallState = z.infer<typeof installStateSchema>;

/** Parses stored JSON, falling back to `fallback` when it is missing or invalid. */
export function parseStored<T>(schema: z.ZodType<T>, raw: string | undefined, fallback: T): T {
  if (raw === undefined) return fallback;
  try {
    const result = schema.safeParse(JSON.parse(raw));
    return result.success ? result.data : fallback;
  } catch {
    return fallback;
  }
}
