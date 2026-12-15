import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SqliteEtaStore } from '../src/store/sqliteStore.js';
import { classifyPhase } from '../src/engine/phaseClassifier.js';
import { computeEstimate, scoreRunAccuracy } from '../src/engine/estimator.js';
import { SessionTracker } from '../src/engine/sessionTracker.js';
import type { BaselineStats } from '../src/types.js';

const SAMPLE_BASELINE: BaselineStats = {
  sampleCount: 12,
  p25Ms: 120_000,
  medianMs: 180_000,
  p75Ms: 240_000,
  avgSecPerToolCall: 12,
  phaseRatios: { thinking: 0.25, reading: 0.25, coding: 0.35, commands: 0.15 },
  source: 'exact',
};

describe('phaseClassifier', () => {
  it('classifies tool calls into thinking, reading, coding, and commands', () => {
    assert.equal(classifyPhase('read_file', 'Reading src/index.ts'), 'reading');
    assert.equal(classifyPhase('edit_file', 'Updating estimator'), 'coding');
    assert.equal(classifyPhase('run_command', 'npm test'), 'commands');
    assert.equal(classifyPhase(undefined, 'Planning refactor'), 'thinking');
  });
});

describe('computeEstimate & scoreRunAccuracy', () => {
  it('keeps progress strictly monotonic and eases overrun between 95% and 98%', () => {
    const now = 1_765_000_000_000;
    const mid = computeEstimate(
      {
        elapsedMs: 90_000,
        nowMs: now,
        status: 'running',
        previousProgressPct: 10,
        toolCalls: 4,
        stepsCompleted: null,
        stepsTotal: null,
      },
      SAMPLE_BASELINE
    );
    assert.equal(mid.status, 'running');
    assert.ok(mid.progressPct >= 40 && mid.progressPct <= 60);
    assert.ok(mid.etaMaxMs > mid.etaMinMs);
    assert.ok(mid.finishAtIso !== null);

    // Overrun by 2 minutes past p75 (240s -> 360s)
    const overrun = computeEstimate(
      {
        elapsedMs: 360_000,
        nowMs: now + 270_000,
        status: 'running',
        previousProgressPct: mid.progressPct,
        toolCalls: 14,
        stepsCompleted: null,
        stepsTotal: null,
      },
      SAMPLE_BASELINE
    );
    assert.equal(overrun.status, 'overrunning');
    assert.ok(overrun.progressPct >= 95 && overrun.progressPct <= 98);
    assert.ok(overrun.overrunMs > 60_000);
    assert.ok(overrun.etaMinMs > 0);
  });

  it('scores accuracy higher when actual lands within predicted range', () => {
    const hit = scoreRunAccuracy(190_000, 150_000, 220_000, 185_000);
    assert.equal(hit.withinRange, true);
    assert.ok(hit.accuracyScore >= 85);

    const miss = scoreRunAccuracy(400_000, 150_000, 220_000, 185_000);
    assert.equal(miss.withinRange, false);
    assert.ok(miss.accuracyScore < 60);
  });
});

describe('SessionTracker', () => {
  it('pauses active timer during waiting_for_user and excludes idle wait time', () => {
    const store = new SqliteEtaStore(':memory:');
    try {
      const tracker = new SessionTracker(store);
      const notifications: string[] = [];
      tracker.onNotification((n) => notifications.push(n.type));

      const t0 = 1_765_000_000_000;
      tracker.ingest({
        type: 'turn_started',
        tool: 'antigravity',
        sessionId: 's1',
        turnId: 't1',
        timestampMs: t0,
        chatName: 'Build engine',
        // Missing model tests partial-signal fallback
      });

      tracker.ingest({
        type: 'phase_activity',
        tool: 'antigravity',
        sessionId: 's1',
        timestampMs: t0 + 30_000,
        phase: 'coding',
        taskLabel: 'Editing estimator.ts',
        isToolCall: true,
      });

      tracker.ingest({
        type: 'waiting_for_user',
        tool: 'antigravity',
        sessionId: 's1',
        timestampMs: t0 + 60_000,
        reason: 'Confirm migration plan',
      });

      // 20 minutes pass while waiting for user
      const pausedSnap = tracker.tick(t0 + 60_000 + 1_200_000);
      assert.equal(pausedSnap.sessions[0].status, 'waiting');
      assert.equal(pausedSnap.sessions[0].model, 'Unknown model');
      assert.equal(pausedSnap.sessions[0].elapsedMs, 60_000);
      assert.equal(pausedSnap.waitingCount, 1);
      assert.deepEqual(notifications, ['waiting']);

      // User resumes at +20m, turn finishes 30s later -> total active = 90s
      tracker.ingest({
        type: 'phase_activity',
        tool: 'antigravity',
        sessionId: 's1',
        timestampMs: t0 + 60_000 + 1_200_000,
        phase: 'commands',
        taskLabel: 'Running tests',
        isToolCall: true,
      });
      tracker.ingest({
        type: 'turn_finished',
        tool: 'antigravity',
        sessionId: 's1',
        timestampMs: t0 + 90_000 + 1_200_000,
      });

      const runs = store.getRecentRuns(5);
      assert.equal(runs.length, 1);
      assert.equal(runs[0].activeDurationMs, 90_000);
      assert.deepEqual(notifications, ['waiting', 'completed']);
    } finally {
      store.close();
    }
  });

  it('computes combined allDoneByIso when 2+ sessions run concurrently', () => {
    const store = new SqliteEtaStore(':memory:');
    try {
      const tracker = new SessionTracker(store);
      const t0 = 1_765_000_000_000;

      tracker.ingest({
        type: 'turn_started',
        tool: 'antigravity',
        sessionId: 's1',
        turnId: 't1',
        timestampMs: t0,
        model: 'gemini-4-neon-medium',
      });
      const single = tracker.tick(t0 + 10_000);
      assert.equal(single.activeCount, 1);
      assert.equal(single.allDoneByIso, null);

      tracker.ingest({
        type: 'turn_started',
        tool: 'codex',
        sessionId: 's2',
        turnId: 't2',
        timestampMs: t0 + 5_000,
        model: 'gpt-6',
      });
      const multi = tracker.tick(t0 + 15_000);
      assert.equal(multi.activeCount, 2);
      assert.ok(multi.allDoneByIso !== null);
    } finally {
      store.close();
    }
  });
});
