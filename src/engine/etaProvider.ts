import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import type { EtaStore } from '../store/types.js';
import type { EtaPrediction, EtaProviderStatus, Phase, ToolId } from '../types.js';
import {
  getAgentEtaDir,
  getManagedPredictScript,
  getManagedPythonBin,
  loadModelConfig,
} from '../models/manager.js';

export type EtaMode =
  | 'auto'
  | 'local'
  | 'local-sqlite'
  | 'mock'
  | 'lite'
  | 'flash'
  | 'pro'
  | 'rwkv-0.4b'
  | 'rwkv-1.5b'
  | (string & {});

export function normalizeAgentEtaMode(mode: string): string {
  const m = mode.trim().toLowerCase();
  if (m === 'flash') return 'rwkv-0.4b';
  if (m === 'pro') return 'rwkv-1.5b';
  if (!m || m === 'auto') return 'lite';
  return m;
}

export function formatModelDisplayName(mode: string): string {
  const m = mode.trim().toLowerCase();
  if (m === 'lite') return 'lynxhorizon-1 lite';
  if (m === 'flash' || m === 'rwkv-0.4b') return 'lynxhorizon-1 flash';
  if (m === 'pro' || m === 'rwkv-1.5b') return 'lynxhorizon-1 pro';
  if (m === 'local' || m === 'local-sqlite') return 'local-sqlite';
  if (m === 'mock') return 'demo-mock';
  return mode;
}

export interface EtaSessionInput {
  sessionKey: string;
  sessionId: string;
  filePath?: string;
  elapsedMs: number;
  isDone: boolean;
  tool?: ToolId;
  model?: string;
  repoName?: string;
  currentPhase?: Phase;
  toolCalls?: number;
  stepsCompleted?: number | null;
  stepsTotal?: number | null;
  isWaiting?: boolean;
}

export type PredictionListener = (
  sessionKey: string,
  prediction: EtaPrediction
) => void;

export interface EtaProvider {
  readonly mode: string;
  start(): void;
  requestUpdate(input: EtaSessionInput): void;
  getLatest(sessionKey: string): EtaPrediction | null;
  forget(sessionKey: string): void;
  onPrediction(cb: PredictionListener): () => void;
  stop(): Promise<void> | void;
}

export const DONE_PREDICTION = (mode: string): EtaPrediction => ({
  eta_seconds: 0,
  eta_range: [0, 0],
  remaining_tokens: 0,
  remaining_steps: 0,
  est_cost_usd: 0.0,
  status: 'done',
  reason: 'turn complete',
  delta_seconds: 0,
  live_tok_per_s: 0,
  live_tool_s: 0,
  mode,
});

export function createWarmingUpPrediction(mode: string): EtaPrediction {
  return {
    eta_seconds: 0,
    eta_range: [0, 0],
    remaining_tokens: 0,
    remaining_steps: 0,
    est_cost_usd: 0.0,
    status: 'starting',
    reason: 'warming up...',
    delta_seconds: 0,
    live_tok_per_s: 0,
    live_tool_s: 0,
    mode,
  };
}

interface MockStageTemplate {
  status: Exclude<EtaProviderStatus, 'done'>;
  etaSeconds: number;
  etaRange: [number, number];
  remainingTokens: number;
  remainingSteps: number;
  estCostUsd: number;
  reason: string;
  deltaSeconds: number;
  liveTokPerS: number;
  liveToolS: number;
}

const MOCK_STAGES: readonly MockStageTemplate[] = [
  {
    status: 'starting',
    etaSeconds: 142,
    etaRange: [71, 263],
    remainingTokens: 4800,
    remainingSteps: 9,
    estCostUsd: 0.09,
    reason: 'scouting prompt, no tool calls yet',
    deltaSeconds: 0,
    liveTokPerS: 52.0,
    liveToolS: 2.5,
  },
  {
    status: 'reading',
    etaSeconds: 108,
    etaRange: [64, 175],
    remainingTokens: 3600,
    remainingSteps: 7,
    estCostUsd: 0.07,
    reason: 'inspecting repo context & tests',
    deltaSeconds: 0,
    liveTokPerS: 50.0,
    liveToolS: 2.4,
  },
  {
    status: 'editing',
    etaSeconds: 75,
    etaRange: [50, 115],
    remainingTokens: 2400,
    remainingSteps: 5,
    estCostUsd: 0.06,
    reason: 'editing implementation, checks pending',
    deltaSeconds: 0,
    liveTokPerS: 48.0,
    liveToolS: 2.5,
  },
  {
    status: 'editing',
    etaSeconds: 82,
    etaRange: [56, 128],
    remainingTokens: 2700,
    remainingSteps: 6,
    estCostUsd: 0.07,
    reason: 'test failure detected, expanding fix',
    deltaSeconds: 24,
    liveTokPerS: 47.0,
    liveToolS: 2.8,
  },
  {
    status: 'verifying',
    etaSeconds: 26,
    etaRange: [15, 42],
    remainingTokens: 800,
    remainingSteps: 2,
    estCostUsd: 0.02,
    reason: 'running final checks & summary',
    deltaSeconds: -18,
    liveTokPerS: 54.0,
    liveToolS: 2.1,
  },
];

function hashSessionKey(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Deterministic mock EtaProvider (DEFAULT during development).
 * Steps smoothly through starting -> reading -> editing -> verifying -> done
 * matching the exact LinkHorizon-1 JSON response schema.
 */
export class MockEtaProvider implements EtaProvider {
  readonly mode: string;
  private readonly latest = new Map<string, EtaPrediction>();
  private readonly lastStageIdx = new Map<string, number>();
  private readonly listeners = new Set<PredictionListener>();

  constructor(mode: string = 'mock') {
    this.mode = mode;
  }

  start(): void {
    // No background process required for mock mode
  }

  requestUpdate(input: EtaSessionInput): void {
    const prediction = this.computeMockPrediction(input);
    this.latest.set(input.sessionKey, prediction);
    for (const cb of this.listeners) {
      try {
        cb(input.sessionKey, prediction);
      } catch {
        // Isolate listener failures
      }
    }
  }

  getLatest(sessionKey: string): EtaPrediction | null {
    return this.latest.get(sessionKey) ?? null;
  }

  forget(sessionKey: string): void {
    this.latest.delete(sessionKey);
    this.lastStageIdx.delete(sessionKey);
  }

  onPrediction(cb: PredictionListener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  stop(): void {
    this.latest.clear();
    this.lastStageIdx.clear();
  }

  private computeMockPrediction(input: EtaSessionInput): EtaPrediction {
    if (input.isDone) {
      this.lastStageIdx.delete(input.sessionKey);
      return DONE_PREDICTION(this.mode);
    }

    const elapsedSec = Math.max(0, Math.floor(input.elapsedMs / 1000));
    const seed = hashSessionKey(input.sessionKey);
    // Deterministic per-session scale factor in [0.85, 1.2]
    const scale = 0.85 + ((seed % 36) / 100);

    let stageIdx = 0;
    if (elapsedSec >= 130) {
      stageIdx = 4; // verifying
    } else if (elapsedSec >= 95) {
      stageIdx = 3; // editing (scope spike +24s)
    } else if (elapsedSec >= 55) {
      stageIdx = 2; // editing
    } else if (elapsedSec >= 20) {
      stageIdx = 1; // reading
    } else {
      stageIdx = 0; // starting
    }

    const prevStageIdx = this.lastStageIdx.get(input.sessionKey);
    this.lastStageIdx.set(input.sessionKey, stageIdx);

    const stage = MOCK_STAGES[stageIdx];
    const stageStartSec = [0, 20, 55, 95, 130][stageIdx];
    const withinStageSec = Math.max(0, elapsedSec - stageStartSec);

    const baseEta = Math.round(stage.etaSeconds * scale);
    const etaSeconds = Math.max(4, baseEta - withinStageSec);
    const lo = Math.max(2, Math.round(stage.etaRange[0] * scale) - Math.round(withinStageSec * 0.7));
    const hi = Math.max(lo + 4, Math.round(stage.etaRange[1] * scale) - withinStageSec);

    const progressWithinStage = Math.min(0.85, withinStageSec / Math.max(20, baseEta));
    const remainingTokens = Math.max(
      100,
      Math.round((stage.remainingTokens * scale * (1 - progressWithinStage * 0.6)) / 50) * 50
    );
    const remainingSteps = Math.max(
      1,
      Math.round(stage.remainingSteps * (1 - progressWithinStage * 0.4))
    );
    const estCostUsd = Number(
      Math.max(0.01, stage.estCostUsd * scale * (1 - progressWithinStage * 0.5)).toFixed(2)
    );

    // Emit delta_seconds as a transient jump when entering a spike/drop stage
    const deltaSeconds =
      prevStageIdx !== undefined && prevStageIdx !== stageIdx ? stage.deltaSeconds : 0;

    return {
      eta_seconds: etaSeconds,
      eta_range: [lo, hi],
      remaining_tokens: remainingTokens,
      remaining_steps: remainingSteps,
      est_cost_usd: estCostUsd,
      status: stage.status,
      reason: stage.reason,
      delta_seconds: deltaSeconds,
      live_tok_per_s: stage.liveTokPerS,
      live_tool_s: stage.liveToolS,
      mode: this.mode,
    };
  }
}

function phaseToProviderStatus(
  phase: Phase | undefined,
  elapsedSec: number,
  toolCalls: number
): Exclude<EtaProviderStatus, 'done'> {
  if (phase === 'reading') return 'reading';
  if (phase === 'coding') return 'editing';
  if (phase === 'commands') return 'verifying';
  if (toolCalls === 0 && elapsedSec < 12) return 'starting';
  return 'reading';
}

/**
 * Real local ETA provider backed by the user's node:sqlite historical baselines
 * and live session telemetry (elapsed time, phase, tool calls, step progress).
 * Used automatically in live mode when LinkHorizon-1's predict.py daemon is not attached.
 */
export class LocalBaselineEtaProvider implements EtaProvider {
  readonly mode: string;
  private readonly store: EtaStore;
  private readonly latest = new Map<string, EtaPrediction>();
  private readonly listeners = new Set<PredictionListener>();

  constructor(store: EtaStore, mode: string = 'local-sqlite') {
    this.store = store;
    this.mode = mode;
  }

  start(): void {
    // Synchronous local SQLite lookup; no child process required
  }

  requestUpdate(input: EtaSessionInput): void {
    const prediction = this.compute(input);
    this.latest.set(input.sessionKey, prediction);
    for (const cb of this.listeners) {
      try {
        cb(input.sessionKey, prediction);
      } catch {
        // Isolate listener failures
      }
    }
  }

  getLatest(sessionKey: string): EtaPrediction | null {
    return this.latest.get(sessionKey) ?? null;
  }

  forget(sessionKey: string): void {
    this.latest.delete(sessionKey);
  }

  onPrediction(cb: PredictionListener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  stop(): void {
    this.latest.clear();
  }

  private compute(input: EtaSessionInput): EtaPrediction {
    if (input.isDone) {
      return DONE_PREDICTION(this.mode);
    }

    const elapsedMs = Math.max(0, input.elapsedMs);
    const elapsedSec = Math.floor(elapsedMs / 1000);
    const toolCalls = Math.max(0, input.toolCalls ?? 0);

    const baseline = this.store.getBaseline({
      tool: input.tool,
      model: input.model,
      repoName: input.repoName,
    });

    const p25Sec = Math.max(5, Math.round(baseline.p25Ms / 1000));
    const medSec = Math.max(p25Sec + 5, Math.round(baseline.medianMs / 1000));
    const p75Sec = Math.max(medSec + 5, Math.round(baseline.p75Ms / 1000));

    let totalEstSec = medSec;
    let totalLowSec = p25Sec;
    let totalHighSec = p75Sec;

    // Blend explicit step progress (e.g. TodoWrite / task steps) when available
    if (
      input.stepsCompleted !== null &&
      input.stepsCompleted !== undefined &&
      input.stepsTotal !== null &&
      input.stepsTotal !== undefined &&
      input.stepsTotal > 0 &&
      input.stepsCompleted > 0
    ) {
      const frac = Math.min(0.95, input.stepsCompleted / input.stepsTotal);
      const stepTotalSec = Math.round(elapsedSec / frac);
      // Weight observed step velocity more strongly as progress advances
      const w = Math.min(0.75, 0.3 + frac * 0.5);
      totalEstSec = Math.round(stepTotalSec * w + medSec * (1 - w));
      totalLowSec = Math.round(totalEstSec * 0.72);
      totalHighSec = Math.round(totalEstSec * 1.38);
    } else if (elapsedSec >= medSec) {
      // Turn ran past median baseline: project smoothly toward p75 and beyond
      const overrun = elapsedSec - medSec;
      const tailPad = Math.max(15, Math.round((p75Sec - medSec) * 0.6 + overrun * 0.35));
      totalEstSec = elapsedSec + tailPad;
      totalLowSec = elapsedSec + Math.max(5, Math.round(tailPad * 0.45));
      totalHighSec = elapsedSec + Math.max(tailPad + 10, Math.round(tailPad * 1.85));
    }

    const etaSeconds = Math.max(3, totalEstSec - elapsedSec);
    const lowSec = Math.max(2, Math.min(etaSeconds, totalLowSec - elapsedSec));
    const highSec = Math.max(etaSeconds + 4, totalHighSec - elapsedSec);

    const avgToolSec = Math.max(1.5, baseline.avgSecPerToolCall || 14);
    const remainingSteps = Math.max(1, Math.round(etaSeconds / avgToolSec));
    const liveTokPerS = 48.0;
    const remainingTokens = Math.max(100, Math.round((etaSeconds * liveTokPerS * 0.55) / 50) * 50);
    const estCostUsd = Number(((remainingTokens / 1_000_000) * 15).toFixed(4));

    const status = phaseToProviderStatus(input.currentPhase, elapsedSec, toolCalls);

    let reason: string;
    if (input.isWaiting) {
      reason = 'paused · waiting for user input';
    } else if (
      input.stepsCompleted !== null &&
      input.stepsCompleted !== undefined &&
      input.stepsTotal !== null &&
      input.stepsTotal !== undefined &&
      input.stepsTotal > 0
    ) {
      reason = `${status} · step ${input.stepsCompleted}/${input.stepsTotal} (local SQLite)`;
    } else if (baseline.sampleCount > 0) {
      reason = `${status} · calibrated from ${baseline.sampleCount} local runs (${baseline.source})`;
    } else {
      reason = `${status} · ${toolCalls} tool calls (local baseline)`;
    }

    const prev = this.latest.get(input.sessionKey);
    const rawDelta = prev ? etaSeconds - prev.eta_seconds : 0;
    const deltaSeconds = Math.abs(rawDelta) >= 15 ? rawDelta : 0;

    return {
      eta_seconds: etaSeconds,
      eta_range: [lowSec, highSec],
      remaining_tokens: remainingTokens,
      remaining_steps: remainingSteps,
      est_cost_usd: estCostUsd,
      status,
      reason,
      delta_seconds: deltaSeconds,
      live_tok_per_s: liveTokPerS,
      live_tool_s: Number(avgToolSec.toFixed(1)),
      mode: this.mode,
    };
  }
}

export interface SubprocessEtaProviderOptions {
  mode?: string;
  pythonBin?: string;
  predictScript?: string;
  cwd?: string;
  extraArgs?: string[];
  fallback?: EtaProvider;
}

const VALID_STATUSES = new Set<string>([
  'starting',
  'reading',
  'editing',
  'verifying',
  'fixing errors',
  'tests failing',
  'wrapping_up',
  'delegating',
  'working',
  'done',
]);

export function parseEtaPredictionLine(
  rawLine: string,
  defaultMode: string
): { prediction: EtaPrediction | null; error: string | null } {
  const trimmed = rawLine.trim();
  if (!trimmed) return { prediction: null, error: null };

  let parsed: Record<string, unknown>;
  try {
    const obj = JSON.parse(trimmed);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      return { prediction: null, error: 'Non-object JSON payload' };
    }
    parsed = obj as Record<string, unknown>;
  } catch {
    return { prediction: null, error: 'Malformed JSON line' };
  }

  if (typeof parsed.error === 'string' && parsed.error.length > 0 && typeof parsed.eta_seconds !== 'number') {
    return { prediction: null, error: parsed.error };
  }

  const etaSeconds = Number(parsed.eta_seconds);
  if (!Number.isFinite(etaSeconds)) {
    return { prediction: null, error: 'Missing numeric eta_seconds' };
  }

  const rawRange = Array.isArray(parsed.eta_range) ? parsed.eta_range : [etaSeconds, etaSeconds];
  const low = Number(rawRange[0]);
  const high = Number(rawRange[1]);
  const etaRange: [number, number] = [
    Number.isFinite(low) ? Math.max(0, Math.round(low)) : Math.max(0, Math.round(etaSeconds)),
    Number.isFinite(high) ? Math.max(0, Math.round(high)) : Math.max(0, Math.round(etaSeconds)),
  ];
  if (etaRange[1] < etaRange[0]) {
    etaRange[1] = etaRange[0];
  }

  const rawStatus = typeof parsed.status === 'string' ? parsed.status : 'editing';
  const status: EtaProviderStatus = VALID_STATUSES.has(rawStatus)
    ? (rawStatus as EtaProviderStatus)
    : etaSeconds <= 0
      ? 'done'
      : 'editing';

  const prediction: EtaPrediction = {
    eta_seconds: Math.max(0, Math.round(etaSeconds)),
    eta_range: etaRange,
    remaining_tokens: Math.max(0, Math.round(Number(parsed.remaining_tokens) || 0)),
    remaining_steps: Math.max(0, Math.round(Number(parsed.remaining_steps) || 0)),
    est_cost_usd: Number((Number(parsed.est_cost_usd) || 0).toFixed(4)),
    status,
    reason: typeof parsed.reason === 'string' && parsed.reason.trim().length > 0
      ? parsed.reason.trim()
      : status === 'done'
        ? 'turn complete'
        : 'estimating...',
    delta_seconds: Math.round(Number(parsed.delta_seconds) || 0),
    live_tok_per_s: Number((Number(parsed.live_tok_per_s) || 0).toFixed(1)),
    live_tool_s: Number((Number(parsed.live_tool_s) || 0).toFixed(1)),
    mode: typeof parsed.mode === 'string' && parsed.mode.length > 0 ? parsed.mode : defaultMode,
  };

  if (typeof parsed.speed_note === 'string' && parsed.speed_note.length > 0) {
    prediction.speed_note = parsed.speed_note;
  }
  if (typeof parsed.error === 'string' && parsed.error.length > 0) {
    prediction.error = parsed.error;
  }

  return { prediction, error: null };
}

/**
 * agent-eta (lynxhorizon-1) persistent stdin/stdout daemon adapter.
 * Spawns `python predict.py --serve --mode <mode>` (default `lite`).
 * Writes `<session_jsonl_path>\n` to stdin and reads one JSON object per line from stdout.
 * Gracefully falls back to LocalBaselineEtaProvider or MockEtaProvider on errors/exits.
 */
export class SubprocessEtaProvider implements EtaProvider {
  readonly mode: string;
  private readonly pythonBin: string;
  private readonly predictScript: string;
  private readonly cwd?: string;
  private readonly extraArgs: string[];
  private readonly fallback: EtaProvider;

  private child: ChildProcessWithoutNullStreams | null = null;
  private rl: readline.Interface | null = null;
  private alive = false;
  private stopped = false;

  private readonly latest = new Map<string, EtaPrediction>();
  private readonly inFlightQueue: string[] = [];
  private readonly listeners = new Set<PredictionListener>();

  constructor(opts: SubprocessEtaProviderOptions = {}) {
    this.mode = normalizeAgentEtaMode(opts.mode ?? 'lite');
    this.pythonBin =
      opts.pythonBin ?? process.env.LYNXPACE_PYTHON ?? process.env.LYNXSPACE_PYTHON ?? 'python';
    this.predictScript =
      opts.predictScript ??
      process.env.LYNXPACE_PREDICT_SCRIPT ??
      process.env.LYNXSPACE_PREDICT_SCRIPT ??
      'predict.py';
    this.cwd = opts.cwd;
    this.extraArgs = opts.extraArgs ?? [];
    this.fallback = opts.fallback ?? new MockEtaProvider('mock');
  }

  start(): void {
    if (this.child || this.stopped) return;

    const args = [
      this.predictScript,
      '--serve',
      '--mode',
      this.mode,
      ...this.extraArgs,
    ];

    try {
      const child = spawn(this.pythonBin, args, {
        cwd: this.cwd,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      this.child = child;
      this.alive = true;

      const rl = readline.createInterface({ input: child.stdout });
      this.rl = rl;

      rl.on('line', (line: string) => {
        const sessionKey = this.inFlightQueue.shift();
        if (!sessionKey) return;

        const { prediction, error } = parseEtaPredictionLine(line, this.mode);
        if (prediction) {
          this.latest.set(sessionKey, prediction);
          this.notify(sessionKey, prediction);
          return;
        }

        // Transient {"error": "..."} or parse glitch:
        // retain last valid state, or show "warming up..." on cold start
        if (error && !this.latest.has(sessionKey)) {
          const warming = createWarmingUpPrediction(this.mode);
          this.latest.set(sessionKey, warming);
          this.notify(sessionKey, warming);
        }
      });

      child.on('error', () => {
        this.markDead();
      });

      child.on('exit', () => {
        this.markDead();
      });

      // Prevent unhandled stdin pipe errors if subprocess exits mid-write
      child.stdin.on('error', () => {
        this.markDead();
      });
    } catch {
      this.markDead();
    }
  }

  requestUpdate(input: EtaSessionInput): void {
    if (input.isDone) {
      const done = DONE_PREDICTION(this.alive ? this.mode : this.fallback.mode);
      this.latest.set(input.sessionKey, done);
      this.notify(input.sessionKey, done);
      return;
    }

    // If daemon is unavailable or no .jsonl path exists (e.g. demo mode), fall back gracefully
    if (!this.alive || !this.child || !input.filePath) {
      this.fallback.requestUpdate(input);
      const mockPred = this.fallback.getLatest(input.sessionKey);
      if (mockPred) {
        this.latest.set(input.sessionKey, mockPred);
        this.notify(input.sessionKey, mockPred);
      }
      return;
    }

    // Cold-start placeholder until first daemon response arrives
    if (!this.latest.has(input.sessionKey)) {
      const warming = createWarmingUpPrediction(this.mode);
      this.latest.set(input.sessionKey, warming);
      this.notify(input.sessionKey, warming);
    }

    // Avoid unbounded queue growth if daemon is temporarily slow
    if (this.inFlightQueue.length < 32) {
      this.inFlightQueue.push(input.sessionKey);
      try {
        this.child.stdin.write(`${input.filePath}\n`);
      } catch {
        this.inFlightQueue.pop();
        this.markDead();
        this.fallback.requestUpdate(input);
        const mockPred = this.fallback.getLatest(input.sessionKey);
        if (mockPred) {
          this.latest.set(input.sessionKey, mockPred);
          this.notify(input.sessionKey, mockPred);
        }
      }
    }
  }

  getLatest(sessionKey: string): EtaPrediction | null {
    return this.latest.get(sessionKey) ?? null;
  }

  forget(sessionKey: string): void {
    this.latest.delete(sessionKey);
    this.fallback.forget(sessionKey);
  }

  onPrediction(cb: PredictionListener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  async stop(): Promise<void> {
    this.stopped = true;
    this.alive = false;
    this.inFlightQueue.length = 0;

    if (this.rl) {
      this.rl.close();
      this.rl = null;
    }

    const child = this.child;
    this.child = null;
    if (child && !child.killed) {
      try {
        child.stdin.end();
      } catch {
        // Ignore
      }
      child.kill();
    }

    this.fallback.stop();
  }

  private markDead(): void {
    this.alive = false;
    this.inFlightQueue.length = 0;
    this.child = null;
  }

  private notify(sessionKey: string, prediction: EtaPrediction): void {
    for (const cb of this.listeners) {
      try {
        cb(sessionKey, prediction);
      } catch {
        // Isolate listener failures
      }
    }
  }
}

export function createEtaProvider(opts: {
  mode?: string;
  pythonBin?: string;
  predictScript?: string;
  cwd?: string;
  store?: EtaStore;
} = {}): EtaProvider {
  const rawMode = (
    opts.mode ??
    process.env.LYNXPACE_ETA_MODE ??
    process.env.LYNXSPACE_ETA_MODE ??
    'auto'
  ).trim();

  if (rawMode === 'mock') {
    return new MockEtaProvider('mock');
  }

  if (rawMode === 'local' || rawMode === 'local-sqlite') {
    return opts.store ? new LocalBaselineEtaProvider(opts.store) : new MockEtaProvider('mock');
  }

  const explicitScript =
    opts.predictScript ??
    process.env.LYNXPACE_PREDICT_SCRIPT ??
    process.env.LYNXSPACE_PREDICT_SCRIPT;

  const cwdScript = path.resolve(opts.cwd ?? process.cwd(), explicitScript ?? 'predict.py');
  const managedScript = getManagedPredictScript();

  const resolveScriptAndPython = (): { script: string | null; pythonBin?: string; cwd?: string } => {
    if (explicitScript) {
      return { script: cwdScript, pythonBin: opts.pythonBin, cwd: opts.cwd };
    }
    if (fs.existsSync(cwdScript)) {
      return { script: cwdScript, pythonBin: opts.pythonBin, cwd: opts.cwd };
    }
    if (fs.existsSync(managedScript)) {
      return {
        script: managedScript,
        pythonBin: opts.pythonBin ?? getManagedPythonBin() ?? undefined,
        cwd: getAgentEtaDir(),
      };
    }
    return { script: null };
  };

  if (rawMode === 'auto' || !rawMode) {
    const config = loadModelConfig();
    if (config.activeModel === 'local') {
      return opts.store ? new LocalBaselineEtaProvider(opts.store) : new MockEtaProvider('mock');
    }
    const found = resolveScriptAndPython();
    if (found.script && fs.existsSync(found.script)) {
      return new SubprocessEtaProvider({
        mode: normalizeAgentEtaMode(config.activeModel),
        pythonBin: found.pythonBin,
        predictScript: found.script,
        cwd: found.cwd,
        fallback: opts.store ? new LocalBaselineEtaProvider(opts.store) : undefined,
      });
    }
    return opts.store ? new LocalBaselineEtaProvider(opts.store) : new MockEtaProvider('mock');
  }

  const found = resolveScriptAndPython();
  return new SubprocessEtaProvider({
    mode: normalizeAgentEtaMode(rawMode),
    pythonBin: found.pythonBin ?? opts.pythonBin,
    predictScript: found.script ?? cwdScript,
    cwd: found.cwd ?? opts.cwd,
    fallback: opts.store ? new LocalBaselineEtaProvider(opts.store) : undefined,
  });
}

/**
 * Post-hoc accuracy scoring for completed historical runs stored in SQLite/JSON.
 */
export function scoreRunAccuracy(
  actualMs: number,
  predictedMinMs: number,
  predictedMaxMs: number,
  predictedMidMs: number
): { withinRange: boolean; accuracyScore: number } {
  const withinRange = actualMs >= predictedMinMs && actualMs <= predictedMaxMs;
  const denom = Math.max(15_000, predictedMidMs);
  const relErr = Math.abs(actualMs - predictedMidMs) / denom;
  const rawScore = Math.max(0, Math.min(100, Math.round((1 - relErr * 0.85) * 100)));
  const bonus = withinRange ? Math.min(100, Math.max(rawScore, 85)) : rawScore;
  return { withinRange, accuracyScore: bonus };
}
