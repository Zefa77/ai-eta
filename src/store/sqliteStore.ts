import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AccuracyStats,
  BaselineStats,
  CompletedRunRecord,
  LeaderboardRow,
  TaskSize,
  ToolId,
  XpSummary,
} from '../types.js';
import {
  computeAccuracyFromRuns,
  computeBaselineFromRuns,
  computeLeaderboardFromRuns,
  computeXpSummary,
} from './stats.js';
import type { BaselineFilter, EtaStore } from './types.js';

interface SqliteRunRow {
  id: string;
  tool: string;
  model: string;
  repo_name: string;
  chat_name: string;
  started_at_ms: number;
  finished_at_ms: number;
  active_duration_ms: number;
  predicted_mid_ms: number | null;
  predicted_min_ms: number | null;
  predicted_max_ms: number | null;
  within_range: number | null;
  accuracy_score: number | null;
  task_size: string;
  tool_calls: number;
  phase_thinking_ms: number;
  phase_reading_ms: number;
  phase_coding_ms: number;
  phase_commands_ms: number;
}

function rowToRecord(row: SqliteRunRow): CompletedRunRecord {
  return {
    id: row.id,
    tool: row.tool as ToolId,
    model: row.model,
    repoName: row.repo_name,
    chatName: row.chat_name,
    startedAtMs: row.started_at_ms,
    finishedAtMs: row.finished_at_ms,
    activeDurationMs: row.active_duration_ms,
    predictedMidMs: row.predicted_mid_ms,
    predictedMinMs: row.predicted_min_ms,
    predictedMaxMs: row.predicted_max_ms,
    withinRange: row.within_range === null ? null : row.within_range === 1,
    accuracyScore: row.accuracy_score,
    taskSize: row.task_size as TaskSize,
    toolCalls: row.tool_calls,
    phaseDurations: {
      thinking: row.phase_thinking_ms,
      reading: row.phase_reading_ms,
      coding: row.phase_coding_ms,
      commands: row.phase_commands_ms,
    },
  };
}

export class SqliteEtaStore implements EtaStore {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    if (dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS runs (
        id TEXT PRIMARY KEY,
        tool TEXT NOT NULL,
        model TEXT NOT NULL,
        repo_name TEXT NOT NULL,
        chat_name TEXT NOT NULL,
        started_at_ms INTEGER NOT NULL,
        finished_at_ms INTEGER NOT NULL,
        active_duration_ms INTEGER NOT NULL,
        predicted_mid_ms INTEGER,
        predicted_min_ms INTEGER,
        predicted_max_ms INTEGER,
        within_range INTEGER,
        accuracy_score REAL,
        task_size TEXT NOT NULL,
        tool_calls INTEGER NOT NULL DEFAULT 0,
        phase_thinking_ms INTEGER NOT NULL DEFAULT 0,
        phase_reading_ms INTEGER NOT NULL DEFAULT 0,
        phase_coding_ms INTEGER NOT NULL DEFAULT 0,
        phase_commands_ms INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_runs_finished ON runs(finished_at_ms DESC);
      CREATE INDEX IF NOT EXISTS idx_runs_tool_model ON runs(tool, model, task_size);
    `);
  }

  recordRun(run: CompletedRunRecord): void {
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO runs (
        id, tool, model, repo_name, chat_name,
        started_at_ms, finished_at_ms, active_duration_ms,
        predicted_mid_ms, predicted_min_ms, predicted_max_ms,
        within_range, accuracy_score, task_size, tool_calls,
        phase_thinking_ms, phase_reading_ms, phase_coding_ms, phase_commands_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      run.id,
      run.tool,
      run.model,
      run.repoName,
      run.chatName,
      Math.round(run.startedAtMs),
      Math.round(run.finishedAtMs),
      Math.max(1, Math.round(run.activeDurationMs)),
      run.predictedMidMs === null ? null : Math.round(run.predictedMidMs),
      run.predictedMinMs === null ? null : Math.round(run.predictedMinMs),
      run.predictedMaxMs === null ? null : Math.round(run.predictedMaxMs),
      run.withinRange === null ? null : run.withinRange ? 1 : 0,
      run.accuracyScore,
      run.taskSize,
      Math.max(0, Math.round(run.toolCalls)),
      Math.max(0, Math.round(run.phaseDurations.thinking)),
      Math.max(0, Math.round(run.phaseDurations.reading)),
      Math.max(0, Math.round(run.phaseDurations.coding)),
      Math.max(0, Math.round(run.phaseDurations.commands))
    );
  }

  getRecentRuns(limit: number): CompletedRunRecord[] {
    const stmt = this.db.prepare(
      'SELECT * FROM runs ORDER BY finished_at_ms DESC LIMIT ?'
    );
    const rows = stmt.all(limit) as unknown as SqliteRunRow[];
    return rows.map(rowToRecord);
  }

  getAllRuns(): CompletedRunRecord[] {
    const stmt = this.db.prepare(
      'SELECT * FROM runs ORDER BY finished_at_ms DESC'
    );
    const rows = stmt.all() as unknown as SqliteRunRow[];
    return rows.map(rowToRecord);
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
    this.db.close();
  }
}
