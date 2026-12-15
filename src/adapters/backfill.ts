import os from 'node:os';
import { SessionTracker } from '../engine/sessionTracker.js';
import type { EtaStore } from '../store/types.js';
import type { ToolId } from '../types.js';
import { IncrementalJsonlReader } from './jsonlReader.js';
import {
  ALL_ADAPTERS,
  detectInstalledTools,
  discoverFilesForAdapter,
} from './registry.js';
import type { LogAdapter, ParseContext } from './types.js';

export interface BackfillResult {
  detectedTools: ToolId[];
  scannedFiles: number;
  importedRuns: number;
}

export function runBackfill(
  store: EtaStore,
  opts: {
    adapters?: readonly LogAdapter[];
    homeDir?: string;
    maxSessionsPerTool?: number;
  } = {}
): BackfillResult {
  const adapters = opts.adapters ?? ALL_ADAPTERS;
  const homeDir = opts.homeDir ?? os.homedir();
  const maxPerTool = opts.maxSessionsPerTool ?? 50;

  const detectedTools = detectInstalledTools(adapters, homeDir);
  const beforeCount = store.getAllRuns().length;
  let scannedFiles = 0;

  // Use a silent tracker so backfill populates store without firing chimes
  const silentTracker = new SessionTracker(store, { completedLingerMs: 0 });

  for (const adapter of adapters) {
    const files = discoverFilesForAdapter(adapter, homeDir, maxPerTool);
    for (const file of files) {
      scannedFiles += 1;
      const lines = IncrementalJsonlReader.readAllCompleteLines(file.filePath);
      const ctx: ParseContext = {
        filePath: file.filePath,
        sessionId: adapter.deriveSessionId(file.filePath),
        fallbackTimestampMs: file.mtimeMs,
        turnCounter: 0,
        activeTurnOpen: false,
      };
      for (const line of lines) {
        const events = adapter.parseLine(line, ctx);
        for (const evt of events) {
          silentTracker.ingest(evt);
        }
      }
    }
  }

  const afterCount = store.getAllRuns().length;
  return {
    detectedTools,
    scannedFiles,
    importedRuns: Math.max(0, afterCount - beforeCount),
  };
}
