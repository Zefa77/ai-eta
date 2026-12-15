import type {
  AccuracyStats,
  BaselineStats,
  CompletedRunRecord,
  LeaderboardRow,
  TaskSize,
  ToolId,
  XpSummary,
} from '../types.js';

export interface BaselineFilter {
  tool?: ToolId;
  model?: string;
  repoName?: string;
  taskSize?: TaskSize;
}

export interface EtaStore {
  recordRun(run: CompletedRunRecord): void;
  getRecentRuns(limit: number): CompletedRunRecord[];
  getAllRuns(): CompletedRunRecord[];
  getBaseline(filter: BaselineFilter): BaselineStats;
  getLeaderboard(taskSize?: TaskSize): LeaderboardRow[];
  getAccuracyStats(windowDays: number, nowMs?: number): AccuracyStats;
  getXpSummary(): XpSummary;
  close(): void;
}
