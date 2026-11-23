import { dirname, join } from 'node:path';
import { app, shell } from 'electron';
import { PRODUCT } from './product.ts';

/**
 * The installer ships as a zip, so nothing adds it to the Start menu: it does so itself on
 * each start, pointing at wherever the zip was extracted (and following it if moved).
 */
export function addStartMenuShortcut(): void {
  if (!app.isPackaged || process.platform !== 'win32') return;
  const shortcut = join(
    app.getPath('appData'),
    'Microsoft',
    'Windows',
    'Start Menu',
    'Programs',
    `${PRODUCT.name}.lnk`,
  );
  let exists = false;
  try {
    if (shell.readShortcutLink(shortcut).target === process.execPath) return;
    exists = true; // points at another copy: update it
  } catch {
    // no shortcut yet
  }
  // 'replace' only overwrites an existing shortcut; 'create' makes a new one.
  shell.writeShortcutLink(shortcut, exists ? 'replace' : 'create', {
    target: process.execPath,
    cwd: dirname(process.execPath),
    description: `${PRODUCT.name}: installs and runs your apps`,
  });
}
