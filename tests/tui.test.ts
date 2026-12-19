import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderHudFrame, type TuiViewState } from '../src/tui/renderer.js';
import { getModelStatuses } from '../src/models/manager.js';
import type { DashboardSnapshot } from '../src/types.js';

function stripAnsi(s: string): string {
  return s.replace(/\x1b\[[0-9;]*m/g, '');
}

function makeSnapshot(overrides: Partial<DashboardSnapshot> = {}): DashboardSnapshot {
  return {
    mode: 'demo',
    generatedAtIso: '2026-12-15T18:00:00Z',
    allDoneByIso: '2026-12-15T18:08:00Z',
    activeCount: 2,
    waitingCount: 0,
    sessions: [
      {
        tool: 'antigravity',
        toolDisplayName: 'Antigravity',
        sessionId: 's1',
        turnId: 't1',
        chatName: 'Build HUD',
        model: 'gemini-4-neon-medium',
        repoName: 'ai-eta',
        currentTask: 'Editing renderer.ts',
        currentPhase: 'coding',
        status: 'running',
        progressPct: 62,
        etaSeconds: 165,
        etaRange: [120, 240],
        remainingTokens: 3200,
        remainingSteps: 6,
        estCostUsd: 0.08,
        etaStatus: 'editing',
        etaReason: 'editing renderer.ts, checks pending',
        deltaSeconds: 24,
        liveTokPerS: 48,
        liveToolS: 2.5,
        etaMode: 'mock',
        etaMinMs: 120_000,
        etaMaxMs: 240_000,
        finishAtIso: '2026-12-15T18:05:00Z',
        elapsedMs: 180_000,
        overrunMs: 0,
        confidence: 'high',
        phaseDurations: { thinking: 30_000, reading: 40_000, coding: 80_000, commands: 30_000 },
        toolCalls: 10,
        stepsCompleted: 3,
        stepsTotal: 5,
        startedAtIso: '2026-12-15T17:57:00Z',
        updatedAtIso: '2026-12-15T18:00:00Z',
      },
      {
        tool: 'codex',
        toolDisplayName: 'Codex CLI',
        sessionId: 's2',
        turnId: 't2',
        chatName: 'Long refactor',
        model: 'gpt-6',
        repoName: 'ai-eta',
        currentTask: 'Running full test suite',
        currentPhase: 'commands',
        status: 'overrunning',
        progressPct: 96.4,
        etaSeconds: 55,
        etaRange: [30, 90],
        remainingTokens: 900,
        remainingSteps: 2,
        estCostUsd: 0.03,
        etaStatus: 'verifying',
        etaReason: 'running full test suite',
        deltaSeconds: 0,
        liveTokPerS: 51,
        liveToolS: 2.2,
        etaMode: 'mock',
        etaMinMs: 30_000,
        etaMaxMs: 90_000,
        finishAtIso: '2026-12-15T18:08:00Z',
        elapsedMs: 420_000,
        overrunMs: 120_000,
        confidence: 'medium',
        phaseDurations: { thinking: 80_000, reading: 90_000, coding: 150_000, commands: 100_000 },
        toolCalls: 22,
        stepsCompleted: null,
        stepsTotal: null,
        startedAtIso: '2026-12-15T17:53:00Z',
        updatedAtIso: '2026-12-15T18:00:00Z',
      },
    ],
    recentRuns: [],
    xp: {
      totalActiveMs: 7_200_000,
      totalHours: 2.0,
      totalXp: 1500,
      level: 6,
      levelTitle: 'Loop Runner',
      currentLevelXp: 120,
      nextLevelXp: 300,
      levelProgressPct: 40,
      completedRuns: 20,
    },
    accuracy7d: { accuracyPct: 92, withinRangePct: 85, scoredCount: 14 },
    muted: false,
    detectedTools: ['antigravity', 'codex'],
    ...overrides,
  };
}

describe('Terminal HUD renderer', () => {
  it('renders full-screen borderless HUD with All Done By header, Braille Lynx backdrop, and exact width alignment', () => {
    const plain = stripAnsi(renderHudFrame(makeSnapshot(), 104, 'http://localhost:4310', 28));
    assert.ok(plain.includes('ALL DONE BY'));
    assert.ok(plain.includes('Antigravity'));
    assert.ok(plain.includes('gemini-4-neon-medium'));
    assert.ok(plain.includes('62%'));
    assert.ok(plain.includes('Overrunning (+2m)'));
    assert.ok(!plain.includes('00:00'));
    // Borderless full-viewport design (no cramped outer box)
    assert.ok(!plain.includes('╭') && !plain.includes('╰'));
    // Contains Unicode Braille Lynx backdrop characters
    assert.ok(/[\u2801-\u28ff]/.test(plain));

    // Every rendered row must align cleanly to exact terminal width (104)
    const rows = plain.split('\n');
    assert.ok(rows.length >= 24);
    for (const line of rows) {
      assert.equal(line.length, 104, `Misaligned HUD line: ${line}`);
    }
  });

  it('handles narrow terminal widths (60 cols) and empty idle state without throwing', () => {
    const narrow = stripAnsi(renderHudFrame(makeSnapshot(), 60, 'http://localhost:4310', 26));
    assert.ok(narrow.length > 0);
    const empty = stripAnsi(
      renderHudFrame(makeSnapshot({ sessions: [], activeCount: 0, allDoneByIso: null }), 60, 'http://localhost:4310', 26)
    );
    assert.ok(empty.includes('Watching local AI coding sessions'));
  });

  it('renders interactive Live inspector, History, and Models tabs cleanly aligned', () => {
    const baseState: TuiViewState = {
      activeTab: 'live',
      selectedSessionIdx: 0,
      inspectSession: true,
      selectedHistoryIdx: 0,
      selectedModelIdx: 0,
      models: getModelStatuses(),
      activeModelSetting: 'lite',
      activeEtaMode: 'lite',
      modelBusy: false,
      statusBanner: null,
    };

    const liveInspect = stripAnsi(
      renderHudFrame(makeSnapshot(), 110, 'http://localhost:4310', 30, baseState)
    );
    assert.ok(liveInspect.includes('[1] Live'));
    assert.ok(liveInspect.includes('INSPECTING:'));
    assert.ok(liveInspect.includes('lynxhorizon-1 lite'));
    for (const line of liveInspect.split('\n')) {
      assert.equal(line.length, 110);
    }

    const modelsTab = stripAnsi(
      renderHudFrame(makeSnapshot(), 110, 'http://localhost:4310', 30, {
        ...baseState,
        activeTab: 'models',
      })
    );
    assert.ok(modelsTab.includes('lynxhorizon-1 lite'));
    assert.ok(modelsTab.includes('lynxhorizon-1 flash'));
    assert.ok(modelsTab.includes('lynxhorizon-1 pro'));
    assert.ok(modelsTab.includes('Install all three'));
    assert.ok(!modelsTab.includes('local-sqlite'));
    assert.ok(modelsTab.includes('23.8s'));
    assert.ok(modelsTab.includes('93.1s'));
    for (const line of modelsTab.split('\n')) {
      assert.equal(line.length, 110);
    }

    const modelsProTab = stripAnsi(
      renderHudFrame(makeSnapshot(), 110, 'http://localhost:4310', 30, {
        ...baseState,
        activeTab: 'models',
        selectedModelIdx: 2,
      })
    );
    assert.ok(modelsProTab.includes('hf.co/notnotnotnoone/lynxhorizon-1'));
    assert.ok(modelsProTab.includes('3.1 GB'));
    for (const line of modelsProTab.split('\n')) {
      assert.equal(line.length, 110);
    }

    const historyTab = stripAnsi(
      renderHudFrame(makeSnapshot(), 110, 'http://localhost:4310', 30, {
        ...baseState,
        activeTab: 'history',
      })
    );
    assert.ok(historyTab.includes('[2] History'));
    for (const line of historyTab.split('\n')) {
      assert.equal(line.length, 110);
    }
  });

  it('strictly fits within terminal rows to prevent vertical scrolling/shaking', () => {
    for (const rows of [22, 28, 36]) {
      const frame = stripAnsi(renderHudFrame(makeSnapshot(), 104, 'http://localhost:4310', rows));
      const lines = frame.split('\n');
      assert.equal(lines.length, rows, `Expected exactly ${rows} rows, got ${lines.length}`);
      for (const line of lines) {
        assert.equal(line.length, 104);
      }
    }
  });

  it('shows big hero ETA, percentage done, and initial-to-refined estimate progression', () => {
    const earlySnap = makeSnapshot({
      sessions: [
        {
          ...makeSnapshot().sessions[0],
          elapsedMs: 4_000,
          toolCalls: 0,
          predictionCount: 1,
          initialEtaSeconds: 169,
        },
      ],
    });
    const earlyPlain = stripAnsi(renderHudFrame(earlySnap, 104, 'http://localhost:4310', 28));
    assert.ok(earlyPlain.includes('ETA'));
    assert.ok(earlyPlain.includes('62% DONE'));
    assert.ok(earlyPlain.includes('INITIAL GUESS'));
    assert.ok(earlyPlain.includes('█'));

    const refinedSnap = makeSnapshot({
      sessions: [
        {
          ...makeSnapshot().sessions[0],
          elapsedMs: 90_000,
          etaSeconds: 120,
          toolCalls: 8,
          predictionCount: 5,
          initialEtaSeconds: 180,
        },
      ],
    });
    const refinedPlain = stripAnsi(renderHudFrame(refinedSnap, 104, 'http://localhost:4310', 28));
    assert.ok(refinedPlain.includes('REFINED ETA'));
    assert.ok(refinedPlain.includes('Started ~3m'));
  });
});
