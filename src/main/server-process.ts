import { spawn, type ChildProcess } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createInterface } from 'node:readline';
import type { ResolvedLaunch } from '../core/launch.ts';

export interface ServerEvents {
  onLine(line: string): void;
  onReady(): void;
  onExit(error: string | undefined): void;
}

const HEALTH_TIMEOUT_MS = 30_000;

/** Runs one app's server and appends its output to a log file. */
export class ServerProcess {
  private child: ChildProcess | undefined;
  private stopping = false;
  private readonly events: ServerEvents;

  constructor(events: ServerEvents) {
    this.events = events;
  }

  get running(): boolean {
    return this.child !== undefined;
  }

  async start(launch: ResolvedLaunch, logFile: string, dataDir: string) {
    if (this.child) return;
    await mkdir(dirname(logFile), { recursive: true });
    await mkdir(dataDir, { recursive: true });
    const log = createWriteStream(logFile, { flags: 'a' });

    this.stopping = false;
    const child = spawn(launch.command, launch.args, {
      cwd: launch.cwd,
      env: { ...process.env, ...launch.env },
      windowsHide: true,
    });
    this.child = child;

    for (const stream of [child.stdout, child.stderr]) {
      stream.pipe(log, { end: false });
      createInterface({ input: stream }).on('line', (line) => {
        this.events.onLine(line);
      });
    }
    child.on('error', (error) => {
      this.finish(`Could not start: ${error.message}`);
    });
    child.on('exit', (code) => {
      log.end();
      this.finish(
        this.stopping || code === 0
          ? undefined
          : `Stopped unexpectedly (exit ${String(code)}). See the logs.`,
      );
    });

    void this.waitUntilHealthy(launch.healthUrl);
  }

  stop(): Promise<void> {
    const child = this.child;
    if (!child) return Promise.resolve();
    this.stopping = true;
    return new Promise((resolveStop) => {
      child.once('exit', () => {
        resolveStop();
      });
      child.kill();
    });
  }

  private finish(error: string | undefined) {
    if (!this.child) return;
    this.child = undefined;
    this.events.onExit(error);
  }

  private async waitUntilHealthy(url: string) {
    const deadline = Date.now() + HEALTH_TIMEOUT_MS;
    while (this.child && Date.now() < deadline) {
      try {
        if ((await fetch(url)).ok) {
          this.events.onReady();
          return;
        }
      } catch {
        // not listening yet
      }
      await new Promise((wait) => setTimeout(wait, 500));
    }
  }
}
