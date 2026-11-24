import type { AppBuild } from '../core/releases.ts';
import type { Task } from '../shared/ipc.ts';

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

/** Download progress between 0 and 1, when the size is known. */
export function taskProgress(task: Task): number | undefined {
  return task.kind === 'downloading' && task.totalBytes
    ? task.receivedBytes / task.totalBytes
    : undefined;
}
