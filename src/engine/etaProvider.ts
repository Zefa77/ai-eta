import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import readline from 'node:readline';
import type { EtaPrediction, EtaProviderStatus } from '../types.js';

export type EtaMode = 'mock' | 'rwkv-1.5b' | 'rwkv-0.4b' | 'lite' | (string & {});

export interface EtaSessionInput {
  sessionKey: string;
  sessionId: string;
  filePath?: string;
  elapsedMs: number;
  isDone: boolean;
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

export interface SubprocessEtaProviderOptions {
  mode?: string;
  pythonBin?: string;
  predictScript?: string;
  cwd?: string;
  extraArgs?: string[];
  fallback?: MockEtaProvider;
}

const VALID_STATUSES = new Set<string>([
  'starting',
  'reading',
  'editing',
  'verifying',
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
 * LinkHorizon-1 persistent stdin/stdout daemon adapter.
 * Spawns `python predict.py --serve --mode <mode>` (default `rwkv-1.5b`).
 * Writes `<session_jsonl_path>\n` to stdin and reads one JSON object per line from stdout.
 * Gracefully falls back to MockEtaProvider or retains last valid state on errors/exits.
 */
export class SubprocessEtaProvider implements EtaProvider {
  readonly mode: string;
  private readonly pythonBin: string;
  private readonly predictScript: string;
  private readonly cwd?: string;
  private readonly extraArgs: string[];
  private readonly fallback: MockEtaProvider;

  private child: ChildProcessWithoutNullStreams | null = null;
  private rl: readline.Interface | null = null;
  private alive = false;
  private stopped = false;

  private readonly latest = new Map<string, EtaPrediction>();
  private readonly inFlightQueue: string[] = [];
  private readonly listeners = new Set<PredictionListener>();

  constructor(opts: SubprocessEtaProviderOptions = {}) {
    this.mode = opts.mode ?? 'rwkv-1.5b';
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
} = {}): EtaProvider {
  const rawMode = (
    opts.mode ??
    process.env.LYNXPACE_ETA_MODE ??
    process.env.LYNXSPACE_ETA_MODE ??
    'mock'
  ).trim();
  if (!rawMode || rawMode === 'mock') {
    return new MockEtaProvider('mock');
  }
  return new SubprocessEtaProvider({
    mode: rawMode,
    pythonBin: opts.pythonBin,
    predictScript: opts.predictScript,
    cwd: opts.cwd,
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
