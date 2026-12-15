import os from 'node:os';
import path from 'node:path';
import { JsonFallbackStore } from './jsonFallback.js';
import { SqliteEtaStore } from './sqliteStore.js';
import type { EtaStore } from './types.js';

export type { BaselineFilter, EtaStore } from './types.js';
export { SqliteEtaStore } from './sqliteStore.js';
export { JsonFallbackStore } from './jsonFallback.js';
export {
  computeAccuracyFromRuns,
  computeBaselineFromRuns,
  computeLeaderboardFromRuns,
  computeXpSummary,
  percentile,
  xpRequiredForLevel,
} from './stats.js';

export function defaultDbPath(homeDir: string = os.homedir()): string {
  return path.join(homeDir, '.lynxpace', 'history.db');
}

export function createStore(dbPath: string = defaultDbPath()): EtaStore {
  try {
    return new SqliteEtaStore(dbPath);
  } catch {
    const jsonPath =
      dbPath === ':memory:' ? null : dbPath.replace(/\.db$/i, '.json');
    return new JsonFallbackStore(jsonPath);
  }
}
