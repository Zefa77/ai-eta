import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderHudFrame } from '../src/tui/renderer.js';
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
  it('renders All Done By header, top-to-bottom hierarchy, aligned rounded borders, and Overrunning label cleanly', () => {
    const plain = stripAnsi(renderHudFrame(makeSnapshot(), 96, 'http://localhost:4310'));
    assert.ok(plain.includes('ALL DONE BY'));
    assert.ok(plain.includes('Antigravity'));
    assert.ok(plain.includes('gemini-4-neon-medium'));
    assert.ok(plain.includes('62%'));
    assert.ok(plain.includes('Overrunning (+2m)'));
    assert.ok(plain.includes('╭') && plain.includes('╰'));
    assert.ok(!plain.includes('00:00'));

    // Every boxed row must align to exact frame width (96)
    const boxedLines = plain.split('\n').filter((l) => l.startsWith('╭') || l.startsWith('│') || l.startsWith('╰'));
    assert.ok(boxedLines.length > 10);
    for (const line of boxedLines) {
      assert.equal(line.length, 96, `Misaligned HUD line: ${line}`);
    }
  });

  it('handles narrow terminal widths (60 cols) and empty idle state without throwing', () => {
    const narrow = stripAnsi(renderHudFrame(makeSnapshot(), 60, 'http://localhost:4310'));
    assert.ok(narrow.length > 0);
    const empty = stripAnsi(
      renderHudFrame(makeSnapshot({ sessions: [], activeCount: 0, allDoneByIso: null }), 60)
    );
    assert.ok(empty.includes('Watching local AI coding sessions'));
  });
});
