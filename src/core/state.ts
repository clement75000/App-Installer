import { z } from 'zod';
import { appBuildSchema, channelSchema } from './releases.ts';

/** User settings, stored as JSON in the installer's data folder. */
export const settingsSchema = z.object({
  channel: channelSchema.default('stable'),
  port: z.number().int().min(1024).max(65_535).default(4380),
  /** Reachable from the tablet on the local network, or from this PC only. */
  lanAccess: z.boolean().default(true),
  /** MSFS Community folder chosen by hand; detected from UserCfg.opt when unset. */
  communityFolder: z.string().min(1).optional(),
});
export type Settings = z.infer<typeof settingsSchema>;

export const defaultSettings: Settings = settingsSchema.parse({});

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
