import type { AppDefinition } from '../core/app-definition.ts';
import { remoteCockpit } from './remote-cockpit.ts';
import { shotDirector } from './shot-director.ts';

/**
 * Every app the installer offers, in display order. To add one, write its definition next to
 * remote-cockpit.ts and list it here (see docs/adding-an-app.md).
 */
export const APPS: readonly AppDefinition[] = [remoteCockpit, shotDirector];

export function findApp(id: string): AppDefinition | undefined {
  return APPS.find((app) => app.id === id);
}
