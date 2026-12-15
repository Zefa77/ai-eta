import fs from 'node:fs';
import path from 'node:path';
import type {
  AccuracyStats,
  BaselineStats,
  CompletedRunRecord,
  LeaderboardRow,
  TaskSize,
  XpSummary,
} from '../types.js';
import {
  computeAccuracyFromRuns,
  computeBaselineFromRuns,
  computeLeaderboardFromRuns,
  computeXpSummary,
} from './stats.js';
import type { BaselineFilter, EtaStore } from './types.js';

export class JsonFallbackStore implements EtaStore {
  private readonly filePath: string | null;
  private readonly runs = new Map<string, CompletedRunRecord>();

  constructor(filePath: string | null = null) {
    this.filePath = filePath;
    if (filePath && fs.existsSync(filePath)) {
      try {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw) as CompletedRunRecord[];
        if (Array.isArray(parsed)) {
          for (const r of parsed) {
            if (r && typeof r.id === 'string') {
              this.runs.set(r.id, r);
            }
          }
        }
      } catch {
        // Ignore corrupted fallback cache and start fresh
      }
    }
  }

  recordRun(run: CompletedRunRecord): void {
    if (this.runs.has(run.id)) return;
    this.runs.set(run.id, run);
    this.flush();
  }

  getRecentRuns(limit: number): CompletedRunRecord[] {
    return this.getAllRuns().slice(0, limit);
  }

  getAllRuns(): CompletedRunRecord[] {
    return Array.from(this.runs.values()).sort(
      (a, b) => b.finishedAtMs - a.finishedAtMs
    );
  }

  getBaseline(filter: BaselineFilter): BaselineStats {
    return computeBaselineFromRuns(this.getAllRuns(), filter);
  }

  getLeaderboard(taskSize?: TaskSize): LeaderboardRow[] {
    return computeLeaderboardFromRuns(this.getAllRuns(), taskSize);
  }

  getAccuracyStats(windowDays: number, nowMs?: number): AccuracyStats {
    return computeAccuracyFromRuns(this.getAllRuns(), windowDays, nowMs);
  }

  getXpSummary(): XpSummary {
    return computeXpSummary(this.getAllRuns());
  }

  close(): void {
    this.flush();
  }

  private flush(): void {
    if (!this.filePath) return;
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(
      this.filePath,
      JSON.stringify(this.getAllRuns(), null, 2),
      'utf8'
    );
  }
}
