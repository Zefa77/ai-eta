import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  JsonFallbackStore,
  SqliteEtaStore,
  createStore,
} from '../src/store/index.js';
import type { CompletedRunRecord } from '../src/types.js';

function makeRun(overrides: Partial<CompletedRunRecord> = {}): CompletedRunRecord {
  const now = 1_765_000_000_000;
  return {
    id: overrides.id ?? `run-${Math.random().toString(36).slice(2)}`,
    tool: overrides.tool ?? 'antigravity',
    model: overrides.model ?? 'gemini-4-neon-medium',
    repoName: overrides.repoName ?? 'ai-eta',
    chatName: overrides.chatName ?? 'Build store',
    startedAtMs: overrides.startedAtMs ?? now - 180_000,
    finishedAtMs: overrides.finishedAtMs ?? now,
    activeDurationMs: overrides.activeDurationMs ?? 180_000,
    predictedMidMs: overrides.predictedMidMs ?? 190_000,
    predictedMinMs: overrides.predictedMinMs ?? 150_000,
    predictedMaxMs: overrides.predictedMaxMs ?? 230_000,
    withinRange: overrides.withinRange ?? true,
    accuracyScore: overrides.accuracyScore ?? 94,
    taskSize: overrides.taskSize ?? 'medium',
    toolCalls: overrides.toolCalls ?? 12,
    phaseDurations: overrides.phaseDurations ?? {
      thinking: 50_000,
      reading: 40_000,
      coding: 60_000,
      commands: 30_000,
    },
  };
}

describe('EtaStore (SqliteEtaStore & JsonFallbackStore)', () => {
  for (const kind of ['sqlite', 'json'] as const) {
    it(`${kind}: deduplicates runs by id and computes baselines with fallback hierarchy`, () => {
      const store =
        kind === 'sqlite'
          ? new SqliteEtaStore(':memory:')
          : new JsonFallbackStore(null);

      try {
        const r1 = makeRun({ id: 'dup-1', activeDurationMs: 180_000, repoName: 'ai-eta' });
        const r2 = makeRun({ id: 'dup-1', activeDurationMs: 999_000, repoName: 'ai-eta' });
        const r3 = makeRun({ id: 'run-2', activeDurationMs: 240_000, repoName: 'ai-eta' });
        const r4 = makeRun({
          id: 'run-3',
          tool: 'codex',
          model: 'gpt-6',
          repoName: 'other',
          activeDurationMs: 90_000,
          taskSize: 'quick',
          toolCalls: 9,
          accuracyScore: 88,
        });

        store.recordRun(r1);
        store.recordRun(r2);
        store.recordRun(r3);
        store.recordRun(r4);

        assert.equal(store.getAllRuns().length, 3);

        const exact = store.getBaseline({
          tool: 'antigravity',
          model: 'gemini-4-neon-medium',
          repoName: 'ai-eta',
          taskSize: 'medium',
        });
        assert.equal(exact.source, 'exact');
        assert.equal(exact.sampleCount, 2);
        assert.equal(exact.medianMs, 210_000);

        const toolFallback = store.getBaseline({
          tool: 'codex',
          model: 'unknown-new-model',
          taskSize: 'quick',
        });
        assert.equal(toolFallback.source, 'tool');
        assert.equal(toolFallback.medianMs, 90_000);

        const defaultFallback = store.getBaseline({
          tool: 'cursor',
          taskSize: 'long',
        });
        assert.equal(defaultFallback.source, 'default');
        assert.ok(defaultFallback.medianMs > 600_000);
      } finally {
        store.close();
      }
    });

    it(`${kind}: computes leaderboard filtered by taskSize, accuracy stats, and XP summary`, () => {
      const store =
        kind === 'sqlite'
          ? new SqliteEtaStore(':memory:')
          : new JsonFallbackStore(null);

      try {
        const now = 1_765_000_000_000;
        store.recordRun(
          makeRun({
            id: 'a1',
            tool: 'codex',
            model: 'gpt-6',
            activeDurationMs: 60_000,
            taskSize: 'quick',
            toolCalls: 6,
            accuracyScore: 96,
            withinRange: true,
            finishedAtMs: now - 10_000,
          })
        );
        store.recordRun(
          makeRun({
            id: 'a2',
            tool: 'antigravity',
            model: 'gemini-4-neon-medium',
            activeDurationMs: 300_000,
            taskSize: 'medium',
            toolCalls: 15,
            accuracyScore: 84,
            withinRange: false,
            finishedAtMs: now - 20_000,
          })
        );

        const quickBoard = store.getLeaderboard('quick');
        assert.equal(quickBoard.length, 1);
        assert.equal(quickBoard[0].tool, 'codex');
        assert.equal(quickBoard[0].secPerToolCall, 10);

        const accuracy = store.getAccuracyStats(7, now);
        assert.equal(accuracy.scoredCount, 2);
        assert.equal(accuracy.accuracyPct, 90);
        assert.equal(accuracy.withinRangePct, 50);

        const xp = store.getXpSummary();
        assert.equal(xp.completedRuns, 2);
        assert.equal(xp.totalActiveMs, 360_000);
        assert.ok(xp.totalXp > 0);
        assert.ok(xp.level >= 1);
      } finally {
        store.close();
      }
    });
  }

  it('persists SQLite DB to disk cleanly via createStore', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-eta-store-'));
    const dbPath = path.join(tmpDir, 'history.db');
    try {
      const store = createStore(dbPath);
      store.recordRun(makeRun({ id: 'disk-1' }));
      store.close();

      const reopened = createStore(dbPath);
      assert.equal(reopened.getRecentRuns(5).length, 1);
      assert.equal(reopened.getRecentRuns(5)[0].id, 'disk-1');
      reopened.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
