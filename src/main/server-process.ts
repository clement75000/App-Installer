import { spawn, type ChildProcess } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { pairingCodeFromLog, serverEnv, serverPaths } from '../core/launch.ts';
import type { Settings } from '../core/state.ts';

export interface ServerEvents {
  onPairingCode(code: string): void;
  onReady(): void;
  onExit(error: string | undefined): void;
}

const HEALTH_TIMEOUT_MS = 30_000;

/** Runs one Remote Cockpit server with the build's own node.exe and logs to a file. */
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

  async start(buildDirectory: string, dataDir: string, logsDir: string, settings: Settings) {
    if (this.child) return;
    const paths = serverPaths(buildDirectory);
    await mkdir(logsDir, { recursive: true });
    await mkdir(dataDir, { recursive: true });
    const log = createWriteStream(join(logsDir, 'server.log'), { flags: 'a' });

    this.stopping = false;
    const child = spawn(paths.node, ['--enable-source-maps', paths.entry], {
      cwd: paths.cwd,
      env: { ...process.env, ...serverEnv(buildDirectory, dataDir, settings) },
      windowsHide: true,
    });
    this.child = child;

    for (const stream of [child.stdout, child.stderr]) {
      stream.pipe(log, { end: false });
      createInterface({ input: stream }).on('line', (line) => {
        const code = pairingCodeFromLog(line);
        if (code) this.events.onPairingCode(code);
      });
    }
    child.on('error', (error) => {
      this.finish(`Could not start the server: ${error.message}`);
    });
    child.on('exit', (code) => {
      log.end();
      this.finish(
        this.stopping || code === 0
          ? undefined
          : `The server stopped (exit ${String(code)}). See the logs.`,
      );
    });

    void this.waitUntilHealthy(settings.port);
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

  private async waitUntilHealthy(port: number) {
    const deadline = Date.now() + HEALTH_TIMEOUT_MS;
    while (this.child && Date.now() < deadline) {
      try {
        const response = await fetch(`http://127.0.0.1:${String(port)}/api/v1/health`);
        if (response.ok) {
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
