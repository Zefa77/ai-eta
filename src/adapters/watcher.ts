import chokidar, { type FSWatcher } from 'chokidar';
import fs from 'node:fs';
import os from 'node:os';
import type { SessionTracker } from '../engine/sessionTracker.js';
import { IncrementalJsonlReader } from './jsonlReader.js';
import { ALL_ADAPTERS, findMatchingAdapter } from './registry.js';
import type { LogAdapter, ParseContext } from './types.js';

export class LogWatcher {
  private readonly adapters: readonly LogAdapter[];
  private readonly homeDir: string;
  private readonly tracker: SessionTracker;
  private readonly reader = new IncrementalJsonlReader();
  private readonly contexts = new Map<string, ParseContext>();
  private watcher: FSWatcher | null = null;
  private readonly onUpdate?: () => void;

  constructor(
    tracker: SessionTracker,
    opts: {
      adapters?: readonly LogAdapter[];
      homeDir?: string;
      onUpdate?: () => void;
    } = {}
  ) {
    this.tracker = tracker;
    this.adapters = opts.adapters ?? ALL_ADAPTERS;
    this.homeDir = opts.homeDir ?? os.homedir();
    this.onUpdate = opts.onUpdate;
  }

  start(): string[] {
    const existingRoots: string[] = [];
    for (const adapter of this.adapters) {
      for (const root of adapter.getSearchRoots(this.homeDir)) {
        if (fs.existsSync(root)) {
          existingRoots.push(root);
        }
      }
    }

    if (existingRoots.length === 0) {
      return [];
    }

    this.watcher = chokidar.watch(existingRoots, {
      persistent: true,
      ignoreInitial: false,
      depth: 8,
      awaitWriteFinish: false,
      usePolling: false,
      ignorePermissionErrors: true,
    });

    this.watcher.on('add', (filePath: string) => {
      const adapter = findMatchingAdapter(filePath, this.adapters);
      if (!adapter) return;
      // Only tail files modified within the last 10 minutes as potentially active;
      // older files were already imported by backfill.
      try {
        const stat = fs.statSync(filePath);
        if (Date.now() - stat.mtimeMs > 10 * 60_000) {
          this.reader.seekToEnd(filePath);
          return;
        }
      } catch {
        return;
      }
      this.processFile(filePath, adapter);
    });

    this.watcher.on('change', (filePath: string) => {
      const adapter = findMatchingAdapter(filePath, this.adapters);
      if (!adapter) return;
      this.processFile(filePath, adapter);
    });

    this.watcher.on('unlink', (filePath: string) => {
      this.reader.forget(filePath);
      this.contexts.delete(filePath);
    });

    return existingRoots;
  }

  async stop(): Promise<void> {
    if (this.watcher) {
      await this.watcher.close();
      this.watcher = null;
    }
  }

  private processFile(filePath: string, adapter: LogAdapter): void {
    const lines = this.reader.readNewLines(filePath);
    if (lines.length === 0) return;

    let ctx = this.contexts.get(filePath);
    if (!ctx) {
      ctx = {
        filePath,
        sessionId: adapter.deriveSessionId(filePath),
        fallbackTimestampMs: Date.now(),
        turnCounter: 0,
        activeTurnOpen: false,
      };
      this.contexts.set(filePath, ctx);
    }

    let emittedAny = false;
    for (const line of lines) {
      ctx.fallbackTimestampMs = Date.now();
      const events = adapter.parseLine(line, ctx);
      for (const evt of events) {
        evt.filePath = evt.filePath ?? filePath;
        this.tracker.ingest(evt);
        emittedAny = true;
      }
    }

    if (emittedAny && this.onUpdate) {
      this.onUpdate();
    }
  }
}
