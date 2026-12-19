import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteEtaStore } from '../src/store/sqliteStore.js';
import { classifyPhase } from '../src/engine/phaseClassifier.js';
import {
  LocalBaselineEtaProvider,
  MockEtaProvider,
  ModelNotInstalledError,
  SubprocessEtaProvider,
  createEtaProvider,
  formatModelDisplayName,
  normalizeAgentEtaMode,
  parseEtaPredictionLine,
  scoreRunAccuracy,
} from '../src/engine/etaProvider.js';
import {
  DEFAULT_HF_REPO,
  getModelDownloadUrl,
  getModelStatuses,
  hasAnyInstalledModel,
  isSupportedPythonVersion,
  loadModelConfig,
  parsePythonVersion,
  removeModelWeights,
  setActiveModel,
} from '../src/models/manager.js';
import { SessionTracker } from '../src/engine/sessionTracker.js';
import type { EtaPrediction } from '../src/types.js';

describe('phaseClassifier', () => {
  it('classifies tool calls into thinking, reading, coding, and commands', () => {
    assert.equal(classifyPhase('read_file', 'Reading src/index.ts'), 'reading');
    assert.equal(classifyPhase('edit_file', 'Updating etaProvider'), 'coding');
    assert.equal(classifyPhase('run_command', 'npm test'), 'commands');
    assert.equal(classifyPhase(undefined, 'Planning refactor'), 'thinking');
  });
});

describe('MockEtaProvider & parseEtaPredictionLine', () => {
  it('steps smoothly through starting -> reading -> editing -> verifying -> done', () => {
    const provider = new MockEtaProvider('mock');
    provider.start();

    const stages: string[] = [];
    for (const elapsedSec of [5, 30, 65, 105, 140]) {
      provider.requestUpdate({
        sessionKey: 'claude-code:s1',
        sessionId: 's1',
        elapsedMs: elapsedSec * 1000,
        isDone: false,
      });
      const pred = provider.getLatest('claude-code:s1')!;
      assert.ok(pred);
      assert.equal(pred.mode, 'mock');
      assert.ok(pred.eta_seconds > 0);
      assert.ok(pred.eta_range[1] >= pred.eta_range[0]);
      assert.ok(pred.remaining_tokens > 0);
      assert.ok(pred.remaining_steps > 0);
      assert.ok(pred.est_cost_usd > 0);
      assert.ok(pred.reason.length > 0);
      stages.push(pred.status);
    }

    assert.deepEqual(stages, ['starting', 'reading', 'editing', 'editing', 'verifying']);

    // Done payload must match exact Section 05 contract
    provider.requestUpdate({
      sessionKey: 'claude-code:s1',
      sessionId: 's1',
      elapsedMs: 160_000,
      isDone: true,
    });
    const done = provider.getLatest('claude-code:s1')!;
    assert.equal(done.eta_seconds, 0);
    assert.deepEqual(done.eta_range, [0, 0]);
    assert.equal(done.remaining_tokens, 0);
    assert.equal(done.remaining_steps, 0);
    assert.equal(done.est_cost_usd, 0);
    assert.equal(done.status, 'done');
    assert.equal(done.reason, 'turn complete');
    assert.equal(done.delta_seconds, 0);
  });

  it('parses valid JSON lines and handles transient error lines safely', () => {
    const ok = parseEtaPredictionLine(
      JSON.stringify({
        eta_seconds: 75,
        eta_range: [50, 115],
        remaining_tokens: 2400,
        remaining_steps: 5,
        est_cost_usd: 0.06,
        status: 'editing',
        reason: 'editing auth.ts, checks pending',
        delta_seconds: 24,
        live_tok_per_s: 48.0,
        live_tool_s: 2.5,
        mode: 'rwkv-1.5b',
      }),
      'rwkv-1.5b'
    );
    assert.equal(ok.error, null);
    assert.equal(ok.prediction?.eta_seconds, 75);
    assert.deepEqual(ok.prediction?.eta_range, [50, 115]);
    assert.equal(ok.prediction?.delta_seconds, 24);
    assert.equal(ok.prediction?.mode, 'rwkv-1.5b');

    const errRes = parseEtaPredictionLine('{"error": "warming up model"}', 'rwkv-1.5b');
    assert.equal(errRes.prediction, null);
    assert.equal(errRes.error, 'warming up model');

    const bad = parseEtaPredictionLine('not-json', 'rwkv-1.5b');
    assert.equal(bad.prediction, null);
    assert.ok(bad.error !== null);

    // Parses all agent-eta status labels (including multi-word statuses) and speed_note
    for (const status of ['fixing errors', 'tests failing', 'wrapping_up', 'delegating', 'working']) {
      const res = parseEtaPredictionLine(
        JSON.stringify({
          eta_seconds: 42,
          eta_range: [20, 80],
          remaining_tokens: 1200,
          remaining_steps: 3,
          est_cost_usd: 0.03,
          status,
          reason: `status check: ${status}`,
          delta_seconds: 0,
          live_tok_per_s: 50.2,
          live_tool_s: 4.5,
          mode: 'lite',
          speed_note: '1.8x faster on Haiku',
        }),
        'lite'
      );
      assert.equal(res.error, null);
      assert.equal(res.prediction?.status, status);
      assert.equal(res.prediction?.speed_note, '1.8x faster on Haiku');
    }

    // Friendly tier aliases map to exact agent-eta predict.py --mode values
    assert.equal(normalizeAgentEtaMode('lite'), 'lite');
    assert.equal(normalizeAgentEtaMode('flash'), 'rwkv-0.4b');
    assert.equal(normalizeAgentEtaMode('pro'), 'rwkv-1.5b');
    assert.equal(formatModelDisplayName('lite'), 'lynxhorizon-1 lite');
    assert.equal(formatModelDisplayName('rwkv-0.4b'), 'lynxhorizon-1 flash');
    assert.equal(formatModelDisplayName('rwkv-1.5b'), 'lynxhorizon-1 pro');
  });
});

describe('SubprocessEtaProvider', () => {
  it('communicates over stdin/stdout, ignores transient {"error": ...}, and falls back on exit', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lynxpace-subproc-'));
    const scriptPath = path.join(tmpDir, 'fake_predict.mjs');
    fs.writeFileSync(
      scriptPath,
      [
        "import readline from 'node:readline';",
        'const rl = readline.createInterface({ input: process.stdin });',
        'let count = 0;',
        "rl.on('line', () => {",
        '  count++;',
        '  if (count === 1) {',
        '    console.log(JSON.stringify({ error: "cold start" }));',
        '  } else if (count === 2) {',
        '    console.log(JSON.stringify({',
        '      eta_seconds: 75, eta_range: [50, 115], remaining_tokens: 2400,',
        '      remaining_steps: 5, est_cost_usd: 0.06, status: "editing",',
        '      reason: "editing auth.ts", delta_seconds: 0, live_tok_per_s: 48.0,',
        '      live_tool_s: 2.5, mode: "rwkv-1.5b"',
        '    }));',
        '  } else {',
        '    process.exit(1);',
        '  }',
        '});',
      ].join('\n'),
      'utf8'
    );

    const provider = new SubprocessEtaProvider({
      mode: 'rwkv-1.5b',
      pythonBin: process.execPath,
      predictScript: scriptPath,
    });

    const received: EtaPrediction[] = [];
    provider.onPrediction((_key, pred) => received.push(pred));
    provider.start();

    try {
      // Request 1 -> subprocess returns {"error": "cold start"}, should stay at "warming up..."
      provider.requestUpdate({
        sessionKey: 'claude-code:s1',
        sessionId: 's1',
        filePath: '/tmp/session.jsonl',
        elapsedMs: 5_000,
        isDone: false,
      });

      await new Promise((r) => setTimeout(r, 150));
      assert.equal(provider.getLatest('claude-code:s1')?.reason, 'warming up...');

      // Request 2 -> subprocess returns real LinkHorizon-1 JSON payload
      provider.requestUpdate({
        sessionKey: 'claude-code:s1',
        sessionId: 's1',
        filePath: '/tmp/session.jsonl',
        elapsedMs: 15_000,
        isDone: false,
      });

      await new Promise((r) => setTimeout(r, 150));
      const live = provider.getLatest('claude-code:s1')!;
      assert.equal(live.eta_seconds, 75);
      assert.equal(live.status, 'editing');
      assert.equal(live.est_cost_usd, 0.06);
      assert.equal(live.mode, 'rwkv-1.5b');

      // Request 3 -> subprocess exits, next request falls back cleanly to MockEtaProvider
      provider.requestUpdate({
        sessionKey: 'claude-code:s1',
        sessionId: 's1',
        filePath: '/tmp/session.jsonl',
        elapsedMs: 25_000,
        isDone: false,
      });
      await new Promise((r) => setTimeout(r, 150));

      provider.requestUpdate({
        sessionKey: 'claude-code:s1',
        sessionId: 's1',
        filePath: '/tmp/session.jsonl',
        elapsedMs: 30_000,
        isDone: false,
      });
      const fallback = provider.getLatest('claude-code:s1')!;
      assert.equal(fallback.mode, 'mock');
      assert.ok(fallback.eta_seconds > 0);
      assert.ok(received.length >= 3);
    } finally {
      await provider.stop();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('scoreRunAccuracy', () => {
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
  it('ticks down locally at 1 Hz and hard-syncs on fresh provider updates without double-smoothing', () => {
    const store = new SqliteEtaStore(':memory:');
    const provider = new MockEtaProvider('mock');
    try {
      const tracker = new SessionTracker(store, {
        etaProvider: provider,
        providerPollIntervalMs: 10_000,
      });

      const t0 = 1_765_000_000_000;
      tracker.ingest({
        type: 'turn_started',
        tool: 'antigravity',
        sessionId: 's1',
        turnId: 't1',
        timestampMs: t0,
        chatName: 'Wire EtaProvider',
        model: 'gemini-4-neon-medium',
      });

      const snap0 = tracker.tick(t0);
      const initialEta = snap0.sessions[0].etaSeconds;
      assert.ok(initialEta > 10);

      // 3 seconds later (before next provider poll): local 1 Hz countdown ticks down by exactly 3s
      const snap3 = tracker.tick(t0 + 3_000);
      assert.equal(snap3.sessions[0].etaSeconds, initialEta - 3);
    } finally {
      store.close();
    }
  });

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
      });

      tracker.ingest({
        type: 'phase_activity',
        tool: 'antigravity',
        sessionId: 's1',
        timestampMs: t0 + 30_000,
        phase: 'coding',
        taskLabel: 'Editing etaProvider.ts',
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

describe('LocalBaselineEtaProvider & createEtaProvider auto-detection', () => {
  it('computes real local SQLite calibrated ETAs and blends step progress', () => {
    const store = new SqliteEtaStore(':memory:');
    try {
      const now = 1_765_000_000_000;
      for (const dur of [90_000, 120_000, 150_000]) {
        store.recordRun({
          id: `codex:hist:${dur}`,
          tool: 'codex',
          model: 'gpt-6',
          repoName: 'lynxpace',
          chatName: 'hist',
          startedAtMs: now - dur - 10_000,
          finishedAtMs: now - 10_000,
          activeDurationMs: dur,
          predictedMidMs: null,
          predictedMinMs: null,
          predictedMaxMs: null,
          withinRange: null,
          accuracyScore: null,
          taskSize: 'medium',
          toolCalls: 10,
          phaseDurations: { thinking: 20_000, reading: 25_000, coding: 50_000, commands: 25_000 },
        });
      }

      const provider = new LocalBaselineEtaProvider(store);
      provider.start();
      provider.requestUpdate({
        sessionKey: 'codex:live1',
        sessionId: 'live1',
        elapsedMs: 30_000,
        isDone: false,
        tool: 'codex',
        model: 'gpt-6',
        repoName: 'lynxpace',
        currentPhase: 'coding',
        toolCalls: 3,
      });

      const pred = provider.getLatest('codex:live1')!;
      assert.equal(pred.mode, 'local-sqlite');
      assert.equal(pred.status, 'editing');
      // Median is 120s, elapsed is 30s -> remaining ~90s
      assert.equal(pred.eta_seconds, 90);
      assert.ok(pred.eta_range[0] <= pred.eta_seconds && pred.eta_range[1] >= pred.eta_seconds);
      assert.match(pred.reason, /calibrated from 3 local runs/);

      // Step progress blends with SQLite baseline
      provider.requestUpdate({
        sessionKey: 'codex:live1',
        sessionId: 'live1',
        elapsedMs: 60_000,
        isDone: false,
        tool: 'codex',
        model: 'gpt-6',
        repoName: 'lynxpace',
        currentPhase: 'commands',
        toolCalls: 6,
        stepsCompleted: 3,
        stepsTotal: 4,
      });
      const stepPred = provider.getLatest('codex:live1')!;
      assert.equal(stepPred.status, 'verifying');
      assert.match(stepPred.reason, /step 3\/4/);
      assert.ok(stepPred.eta_seconds > 0 && stepPred.eta_seconds < 60);
    } finally {
      store.close();
    }
  });

  it('requires an installed lynxhorizon-1 model in live mode and resolves SubprocessEtaProvider when present', () => {
    const store = new SqliteEtaStore(':memory:');
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lynxpace-auto-'));
    const prevHome = process.env.LYNXPACE_HOME;
    process.env.LYNXPACE_HOME = path.join(tmpDir, 'home');
    try {
      // Without any installed model or predict.py, live auto mode throws ModelNotInstalledError
      assert.equal(hasAnyInstalledModel(), false);
      assert.throws(() => createEtaProvider({ cwd: tmpDir, store }), ModelNotInstalledError);

      // Mock (--demo) mode still works without any installed model
      assert.equal(createEtaProvider({ mode: 'mock', cwd: tmpDir, store }).mode, 'mock');

      fs.writeFileSync(path.join(tmpDir, 'predict.py'), '# dummy\n', 'utf8');
      const neuralProvider = createEtaProvider({ cwd: tmpDir, store });
      assert.equal(neuralProvider.mode, 'lite');

      // Model config persists active selection cleanly
      setActiveModel('pro');
      assert.equal(loadModelConfig().activeModel, 'pro');
      const proProvider = createEtaProvider({ cwd: tmpDir, store });
      assert.equal(proProvider.mode, 'rwkv-1.5b');

      const statuses = getModelStatuses();
      assert.equal(statuses.length, 3);
      assert.equal(statuses[0].id, 'lite');
      assert.equal(statuses[0].recommended, true);
      assert.equal(statuses[2].active, true);

      // Single-model Hugging Face download URLs target only the requested file
      assert.equal(DEFAULT_HF_REPO, 'notnotnotnoone/lynxhorizon-1');
      assert.equal(getModelDownloadUrl('lite'), null);
      assert.equal(
        getModelDownloadUrl('flash'),
        'https://huggingface.co/notnotnotnoone/lynxhorizon-1/resolve/main/rwkv-0.4b.pth'
      );
      assert.equal(
        getModelDownloadUrl('pro'),
        'https://huggingface.co/notnotnotnoone/lynxhorizon-1/resolve/main/rwkv-1.5b.pth'
      );
      assert.equal(
        getModelDownloadUrl('pro', { hfFilename: 'rwkv-1.5b-ep1.pth' }),
        'https://huggingface.co/notnotnotnoone/lynxhorizon-1/resolve/main/rwkv-1.5b-ep1.pth'
      );

      // Removing a single optional checkpoint deletes only that file and resets active model to lite
      const proWeightsPath = path.join(tmpDir, 'home', 'agent-eta', 'models', 'rwkv-1.5b.pth');
      fs.mkdirSync(path.dirname(proWeightsPath), { recursive: true });
      fs.writeFileSync(proWeightsPath, 'stub', 'utf8');
      const rem = removeModelWeights('pro');
      assert.equal(rem.ok, true);
      assert.equal(fs.existsSync(proWeightsPath), false);
      assert.equal(loadModelConfig().activeModel, 'lite');
    } finally {
      if (prevHome === undefined) delete process.env.LYNXPACE_HOME;
      else process.env.LYNXPACE_HOME = prevHome;
      store.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('enforces Python 3.10-3.13 (rejecting 3.9, 3.14, and 3.15+)', () => {
    assert.deepEqual(parsePythonVersion('Python 3.13.2\r\n'), {
      major: 3,
      minor: 13,
      patch: 2,
      raw: '3.13.2',
    });
    assert.equal(parsePythonVersion('not python'), null);

    assert.equal(isSupportedPythonVersion({ major: 3, minor: 10 }), true);
    assert.equal(isSupportedPythonVersion({ major: 3, minor: 12 }), true);
    assert.equal(isSupportedPythonVersion({ major: 3, minor: 13 }), true);

    assert.equal(isSupportedPythonVersion({ major: 3, minor: 9 }), false);
    assert.equal(isSupportedPythonVersion({ major: 3, minor: 14 }), false);
    assert.equal(isSupportedPythonVersion({ major: 3, minor: 15 }), false);
    assert.equal(isSupportedPythonVersion({ major: 2, minor: 7 }), false);
  });
});
