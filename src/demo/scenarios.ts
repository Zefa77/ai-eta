import {
  classifyTaskSize,
  type CompletedRunRecord,
  type Phase,
  type ToolId,
} from '../types.js';

export interface DemoStep {
  offsetMs: number;
  type: 'phase' | 'step' | 'waiting' | 'finish';
  phase?: Phase;
  taskLabel?: string;
  isToolCall?: boolean;
  stepsCompleted?: number;
  stepsTotal?: number;
}

export interface DemoSessionScript {
  tool: ToolId;
  sessionId: string;
  chatName: string;
  model: string;
  repoName: string;
  initialElapsedMs: number;
  initialPhase: Phase;
  initialTask: string;
  stepsCompleted: number | null;
  stepsTotal: number | null;
  timeline: DemoStep[];
}

export function buildDemoSeedRuns(nowMs: number = Date.now()): CompletedRunRecord[] {
  const specs: Array<{
    tool: ToolId;
    model: string;
    repo: string;
    chat: string;
    durSec: number;
    predMidSec: number;
    calls: number;
    hoursAgo: number;
    ratios: [number, number, number, number];
  }> = [
    { tool: 'antigravity', model: 'gemini-4-neon-medium', repo: 'lynxpace', chat: 'Design estimation engine', durSec: 215, predMidSec: 225, calls: 16, hoursAgo: 1, ratios: [0.24, 0.21, 0.39, 0.16] },
    { tool: 'antigravity', model: 'gemini-4-neon-medium', repo: 'lynxpace', chat: 'Build SQLite store & tests', durSec: 170, predMidSec: 185, calls: 13, hoursAgo: 3, ratios: [0.22, 0.18, 0.42, 0.18] },
    { tool: 'antigravity', model: 'gemini-4-neon-medium', repo: 'foxback', chat: 'Refactor telemetry parser', durSec: 690, predMidSec: 660, calls: 42, hoursAgo: 9, ratios: [0.29, 0.25, 0.31, 0.15] },
    { tool: 'antigravity', model: 'gemini-4-neon-medium', repo: 'lynxpace', chat: 'Fix CRLF line reader', durSec: 68, predMidSec: 75, calls: 6, hoursAgo: 18, ratios: [0.20, 0.25, 0.35, 0.20] },

    { tool: 'codex', model: 'gpt-6', repo: 'lynxpace', chat: 'Implement Codex log adapter', durSec: 148, predMidSec: 160, calls: 14, hoursAgo: 2, ratios: [0.20, 0.20, 0.38, 0.22] },
    { tool: 'codex', model: 'gpt-6', repo: 'foxback', chat: 'Add CLI flag validation', durSec: 84, predMidSec: 90, calls: 8, hoursAgo: 6, ratios: [0.18, 0.22, 0.40, 0.20] },
    { tool: 'codex', model: 'gpt-6', repo: 'api-gateway', chat: 'Migrate rate-limiter middleware', durSec: 510, predMidSec: 490, calls: 36, hoursAgo: 14, ratios: [0.24, 0.22, 0.34, 0.20] },
    { tool: 'codex', model: 'gpt-6', repo: 'lynxpace', chat: 'Add WebSocket heartbeat', durSec: 95, predMidSec: 105, calls: 9, hoursAgo: 26, ratios: [0.19, 0.18, 0.43, 0.20] },

    { tool: 'claude-code', model: 'claude-sonnet-4-5', repo: 'lynxpace', chat: 'Polish Arctic Ice dashboard tokens', durSec: 260, predMidSec: 250, calls: 19, hoursAgo: 2.5, ratios: [0.27, 0.23, 0.36, 0.14] },
    { tool: 'claude-code', model: 'claude-sonnet-4-5', repo: 'web-studio', chat: 'Audit keyboard focus traps', durSec: 340, predMidSec: 360, calls: 24, hoursAgo: 8, ratios: [0.30, 0.26, 0.30, 0.14] },
    { tool: 'claude-code', model: 'claude-sonnet-4-5', repo: 'web-studio', chat: 'Quick badge spacing tweak', durSec: 54, predMidSec: 60, calls: 5, hoursAgo: 20, ratios: [0.22, 0.24, 0.40, 0.14] },
    { tool: 'claude-code', model: 'claude-sonnet-4-5', repo: 'api-gateway', chat: 'Rewrite OAuth token rotation', durSec: 780, predMidSec: 740, calls: 48, hoursAgo: 32, ratios: [0.31, 0.24, 0.30, 0.15] },

    { tool: 'gemini-cli', model: 'gemini-2.5-pro', repo: 'lynxpace', chat: 'Generate 5-tool fixture logs', durSec: 112, predMidSec: 120, calls: 10, hoursAgo: 4, ratios: [0.25, 0.22, 0.35, 0.18] },
    { tool: 'gemini-cli', model: 'gemini-2.5-pro', repo: 'docs-site', chat: 'Update CLI reference docs', durSec: 195, predMidSec: 210, calls: 14, hoursAgo: 15, ratios: [0.26, 0.28, 0.34, 0.12] },
    { tool: 'gemini-cli', model: 'gemini-2.5-pro', repo: 'docs-site', chat: 'Fix broken anchor links', durSec: 62, predMidSec: 68, calls: 6, hoursAgo: 29, ratios: [0.20, 0.30, 0.35, 0.15] },

    { tool: 'cursor', model: 'claude-4-sonnet', repo: 'web-studio', chat: 'Build Canvas PNG stats card', durSec: 290, predMidSec: 280, calls: 21, hoursAgo: 5, ratios: [0.25, 0.20, 0.41, 0.14] },
    { tool: 'cursor', model: 'claude-4-sonnet', repo: 'web-studio', chat: 'Add responsive grid breakpoints', durSec: 155, predMidSec: 170, calls: 12, hoursAgo: 12, ratios: [0.22, 0.20, 0.44, 0.14] },
    { tool: 'cursor', model: 'claude-4-sonnet', repo: 'lynxpace', chat: 'Fix narrow viewport overflow', durSec: 76, predMidSec: 82, calls: 7, hoursAgo: 22, ratios: [0.21, 0.23, 0.40, 0.16] },
  ];

  return specs.map((s, idx) => {
    const activeDurationMs = s.durSec * 1000;
    const finishedAtMs = nowMs - Math.round(s.hoursAgo * 3_600_000);
    const startedAtMs = finishedAtMs - activeDurationMs;
    const predictedMidMs = s.predMidSec * 1000;
    const predictedMinMs = Math.round(predictedMidMs * 0.8);
    const predictedMaxMs = Math.round(predictedMidMs * 1.22);
    const withinRange =
      activeDurationMs >= predictedMinMs && activeDurationMs <= predictedMaxMs;
    const relErr =
      Math.abs(activeDurationMs - predictedMidMs) /
      Math.max(activeDurationMs, predictedMidMs);
    const accuracyScore = withinRange
      ? Math.max(88, Math.round((1 - relErr) * 100))
      : Math.round((1 - relErr) * 100);

    return {
      id: `demo-seed-${idx + 1}`,
      tool: s.tool,
      model: s.model,
      repoName: s.repo,
      chatName: s.chat,
      startedAtMs,
      finishedAtMs,
      activeDurationMs,
      predictedMidMs,
      predictedMinMs,
      predictedMaxMs,
      withinRange,
      accuracyScore,
      taskSize: classifyTaskSize(activeDurationMs),
      toolCalls: s.calls,
      phaseDurations: {
        thinking: Math.round(activeDurationMs * s.ratios[0]),
        reading: Math.round(activeDurationMs * s.ratios[1]),
        coding: Math.round(activeDurationMs * s.ratios[2]),
        commands: Math.round(activeDurationMs * s.ratios[3]),
      },
    };
  });
}

export const DEMO_SESSIONS: DemoSessionScript[] = [
  {
    tool: 'antigravity',
    sessionId: 'demo-ag-1',
    chatName: 'Build adaptive ETA smoothing',
    model: 'gemini-4-neon-medium',
    repoName: 'lynxpace',
    initialElapsedMs: 112_000,
    initialPhase: 'coding',
    initialTask: 'Editing src/engine/estimator.ts',
    stepsCompleted: 3,
    stepsTotal: 5,
    timeline: [
      { offsetMs: 6_000, type: 'phase', phase: 'commands', taskLabel: 'Running npm test (19 tests)', isToolCall: true },
      { offsetMs: 14_000, type: 'step', stepsCompleted: 4, stepsTotal: 5, taskLabel: 'Verifying monotonic overrun easing' },
      { offsetMs: 24_000, type: 'phase', phase: 'coding', taskLabel: 'Updating sessionTracker.ts', isToolCall: true },
      { offsetMs: 36_000, type: 'finish' },
    ],
  },
  {
    tool: 'codex',
    sessionId: 'demo-cx-1',
    chatName: 'Optimize JSONL tail reader',
    model: 'gpt-6',
    repoName: 'lynxpace',
    initialElapsedMs: 68_000,
    initialPhase: 'reading',
    initialTask: 'Inspecting src/adapters/jsonlReader.ts',
    stepsCompleted: 2,
    stepsTotal: 4,
    timeline: [
      { offsetMs: 5_000, type: 'phase', phase: 'coding', taskLabel: 'Patching byte-offset truncation guard', isToolCall: true },
      { offsetMs: 15_000, type: 'step', stepsCompleted: 3, stepsTotal: 4, taskLabel: 'Running CRLF fixture suite' },
      { offsetMs: 28_000, type: 'phase', phase: 'commands', taskLabel: 'Executing node --test adapters', isToolCall: true },
      { offsetMs: 44_000, type: 'finish' },
    ],
  },
  {
    tool: 'claude-code',
    sessionId: 'demo-cc-1',
    chatName: 'Refine Arctic Ice progress glow',
    model: 'claude-sonnet-4-5',
    repoName: 'lynxpace',
    initialElapsedMs: 145_000,
    initialPhase: 'thinking',
    initialTask: 'Checking contrast ratio on ice-cyan segments',
    stepsCompleted: 4,
    stepsTotal: 6,
    timeline: [
      { offsetMs: 8_000, type: 'phase', phase: 'coding', taskLabel: 'Updating XpProgressBar.tsx', isToolCall: true },
      { offsetMs: 19_000, type: 'waiting', taskLabel: 'Confirm whether to keep 16 or 20 bar segments' },
      { offsetMs: 31_000, type: 'phase', phase: 'commands', taskLabel: 'Rebuilding dist/web bundle', isToolCall: true },
      { offsetMs: 48_000, type: 'finish' },
    ],
  },
  {
    tool: 'cursor',
    sessionId: 'demo-cu-1',
    chatName: 'Export PNG shareable XP card',
    model: 'claude-4-sonnet',
    repoName: 'web-studio',
    initialElapsedMs: 42_000,
    initialPhase: 'coding',
    initialTask: 'Drawing high-DPI canvas stats layout',
    stepsCompleted: 1,
    stepsTotal: 4,
    timeline: [
      { offsetMs: 9_000, type: 'phase', phase: 'reading', taskLabel: 'Reading tool SVG geometry paths', isToolCall: true },
      { offsetMs: 18_000, type: 'step', stepsCompleted: 2, stepsTotal: 4, taskLabel: 'Wiring PNG download handler' },
      { offsetMs: 32_000, type: 'phase', phase: 'commands', taskLabel: 'Verifying typecheck', isToolCall: true },
      { offsetMs: 52_000, type: 'finish' },
    ],
  },
  {
    tool: 'gemini-cli',
    sessionId: 'demo-gm-1',
    chatName: 'Backfill benchmark fixtures',
    model: 'gemini-2.5-pro',
    repoName: 'docs-site',
    initialElapsedMs: 85_000,
    initialPhase: 'commands',
    initialTask: 'Validating 50-session backfill cap',
    stepsCompleted: 2,
    stepsTotal: 3,
    timeline: [
      { offsetMs: 10_000, type: 'phase', phase: 'coding', taskLabel: 'Writing README quickstart snippet', isToolCall: true },
      { offsetMs: 22_000, type: 'finish' },
    ],
  },
];
