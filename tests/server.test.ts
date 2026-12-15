import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import WebSocket from 'ws';
import { SqliteEtaStore } from '../src/store/sqliteStore.js';
import { SessionTracker } from '../src/engine/sessionTracker.js';
import { DemoReplayer } from '../src/demo/demoReplayer.js';
import { startServer } from '../src/server/httpServer.js';

describe('Local HTTP + WebSocket server', () => {
  it('serves REST analytics endpoints, mute toggle, and live WebSocket snapshots', async () => {
    const store = new SqliteEtaStore(':memory:');
    const tracker = new SessionTracker(store, { mode: 'demo' });
    const replayer = new DemoReplayer(store, tracker);
    replayer.start();

    const server = await startServer({
      port: 0,
      tracker,
      store,
      webDistDir: path.resolve('dist/web'),
      onToggleMute: () => tracker.toggleMute(),
    });

    try {
      const stateRes = await fetch(`${server.url}/api/state`);
      assert.equal(stateRes.status, 200);
      const state = (await stateRes.json()) as { mode: string; activeCount: number };
      assert.equal(state.mode, 'demo');
      assert.ok(state.activeCount >= 3);

      const estRes = await fetch(
        `${server.url}/api/estimate?tool=antigravity&size=medium`
      );
      assert.equal(estRes.status, 200);
      const est = (await estRes.json()) as { medianMs: number; confidence: string };
      assert.ok(est.medianMs > 0);
      assert.ok(['low', 'medium', 'high'].includes(est.confidence));

      const boardRes = await fetch(`${server.url}/api/leaderboard?size=medium`);
      assert.equal(boardRes.status, 200);
      const board = (await boardRes.json()) as Array<{ tool: string }>;
      assert.ok(board.length >= 3);

      const xpRes = await fetch(`${server.url}/api/xp`);
      assert.equal(xpRes.status, 200);
      const xp = (await xpRes.json()) as { level: number; totalXp: number };
      assert.ok(xp.level >= 1 && xp.totalXp > 0);

      const muteRes = await fetch(`${server.url}/api/settings/mute`, {
        method: 'POST',
      });
      assert.equal(muteRes.status, 200);
      const muteBody = (await muteRes.json()) as { muted: boolean };
      assert.equal(muteBody.muted, true);

      // Verify WebSocket pushes initial snapshot immediately
      const wsMsg = await new Promise<string>((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
        ws.once('message', (data) => {
          ws.close();
          resolve(data.toString());
        });
        ws.once('error', reject);
      });
      const parsed = JSON.parse(wsMsg) as { type: string; payload: { mode: string } };
      assert.equal(parsed.type, 'snapshot');
      assert.equal(parsed.payload.mode, 'demo');
    } finally {
      replayer.stop();
      await server.close();
      store.close();
    }
  });

  it('automatically falls back to the next free port on EADDRINUSE', async () => {
    const store = new SqliteEtaStore(':memory:');
    const tracker = new SessionTracker(store, { mode: 'demo' });
    const first = await startServer({
      port: 0,
      tracker,
      store,
      webDistDir: path.resolve('dist/web'),
      onToggleMute: () => tracker.toggleMute(),
    });
    const second = await startServer({
      port: first.port,
      tracker,
      store,
      webDistDir: path.resolve('dist/web'),
      onToggleMute: () => tracker.toggleMute(),
    });
    try {
      assert.notEqual(second.port, first.port);
      assert.ok(second.port > first.port);
    } finally {
      await second.close();
      await first.close();
      store.close();
    }
  });
});
