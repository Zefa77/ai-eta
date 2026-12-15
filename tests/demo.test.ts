import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SqliteEtaStore } from '../src/store/sqliteStore.js';
import { SessionTracker } from '../src/engine/sessionTracker.js';
import { DemoReplayer } from '../src/demo/demoReplayer.js';

describe('DemoReplayer (--demo mode)', () => {
  it('seeds history for all 5 tools, launches concurrent live sessions, and stops cleanly', () => {
    const store = new SqliteEtaStore(':memory:');
    const tracker = new SessionTracker(store, { mode: 'demo' });
    const replayer = new DemoReplayer(store, tracker);

    try {
      const now = Date.now();
      replayer.start(now);

      const snap = tracker.tick(now + 1000);
      assert.equal(snap.mode, 'demo');
      assert.equal(snap.detectedTools.length, 5);
      assert.ok(snap.activeCount >= 3);
      assert.ok(snap.allDoneByIso !== null);
      assert.ok(snap.xp.completedRuns >= 15);
      assert.ok(snap.accuracy7d.accuracyPct !== null);
      assert.equal(store.getLeaderboard().length, 5);
    } finally {
      replayer.stop();
      store.close();
    }
  });
});
