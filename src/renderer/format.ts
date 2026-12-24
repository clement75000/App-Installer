import type { AppBuild } from '../core/releases.ts';
import type { AppStatus, InstallerStatus, Task } from '../shared/ipc.ts';

export const formatMegabytes = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`;

export function describeBuild(build: AppBuild): string {
  const date = new Date(build.builtAt).toLocaleDateString(undefined, { dateStyle: 'medium' });
  return `${build.version} · ${date}`;
}

export function describeTask(task: Task): string | undefined {
  switch (task.kind) {
    case 'idle':
      return undefined;
    case 'checking':
      return 'Checking for updates…';
    case 'downloading':
      return task.totalBytes
        ? `Downloading ${formatMegabytes(task.receivedBytes)} of ${formatMegabytes(task.totalBytes)}`
        : `Downloading ${formatMegabytes(task.receivedBytes)}`;
    case 'installing':
      return 'Installing…';
    case 'uninstalling':
      return 'Uninstalling…';
    case 'moving':
      return 'Moving to the new folder…';
  }
}

/** What restarting the installer would interrupt. */
export function restartWarning(apps: readonly AppStatus[]): string | undefined {
  const running = apps.filter(
    ({ server }) => server.state !== 'stopped' && server.state !== 'failed',
  );
  if (running.length === 0) return undefined;
  return `Restarting stops ${running.map(({ name }) => name).join(' and ')}.`;
}

export function describeSelfUpdate({ selfUpdate, autoUpdate, installerVersion }: InstallerStatus) {
  const { state, version = '', receivedBytes, totalBytes } = selfUpdate;
  switch (state) {
    case 'unsupported':
      return `Version ${installerVersion}, run from its source code: it can't update itself.`;
    case 'idle':
    case 'failed':
      return `Version ${installerVersion} is installed.`;
    case 'checking':
      return 'Checking for updates…';
    case 'up-to-date':
      return `Version ${installerVersion} is up to date.`;
    case 'available':
      return `Version ${version} is available. You have ${installerVersion}.`;
    case 'downloading':
      return `Downloading version ${version}: ${formatMegabytes(receivedBytes)} of ${formatMegabytes(totalBytes ?? 0)}`;
    case 'ready':
      return autoUpdate
        ? `Version ${version} is ready. It installs when you close the installer.`
        : `Version ${version} is ready to install.`;
  }
}

/** Download progress between 0 and 1, when the size is known. */
export function taskProgress(task: Task): number | undefined {
  return task.kind === 'downloading' && task.totalBytes
    ? task.receivedBytes / task.totalBytes
    : undefined;
}
