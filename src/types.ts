export type ToolId =
  | 'antigravity'
  | 'codex'
  | 'claude-code'
  | 'gemini-cli'
  | 'cursor';

export const ALL_TOOLS: readonly ToolId[] = [
  'antigravity',
  'codex',
  'claude-code',
  'gemini-cli',
  'cursor',
] as const;

export const TOOL_DISPLAY_NAMES: Record<ToolId, string> = {
  antigravity: 'Antigravity',
  codex: 'Codex CLI',
  'claude-code': 'Claude Code',
  'gemini-cli': 'Gemini CLI',
  cursor: 'Cursor',
};

export type Phase = 'thinking' | 'reading' | 'coding' | 'commands';

export const ALL_PHASES: readonly Phase[] = [
  'thinking',
  'reading',
  'coding',
  'commands',
] as const;

export type PhaseDurations = Record<Phase, number>;

export function emptyPhaseDurations(): PhaseDurations {
  return { thinking: 0, reading: 0, coding: 0, commands: 0 };
}

export type TaskSize = 'quick' | 'medium' | 'long';

export type Confidence = 'low' | 'medium' | 'high';

export function classifyTaskSize(durationMs: number): TaskSize {
  if (durationMs < 120_000) return 'quick';
  if (durationMs <= 600_000) return 'medium';
  return 'long';
}

export interface BaseAdapterEvent {
  tool: ToolId;
  sessionId: string;
  timestampMs: number;
  filePath?: string;
  chatName?: string;
  model?: string;
  repoName?: string;
}

export interface TurnStartedEvent extends BaseAdapterEvent {
  type: 'turn_started';
  turnId: string;
  promptSummary?: string;
}

export interface PhaseActivityEvent extends BaseAdapterEvent {
  type: 'phase_activity';
  phase: Phase;
  taskLabel: string;
  toolCallName?: string;
  isToolCall?: boolean;
}

export interface StepProgressEvent extends BaseAdapterEvent {
  type: 'step_progress';
  completed: number;
  total: number;
  currentStepLabel?: string;
}

export interface WaitingForUserEvent extends BaseAdapterEvent {
  type: 'waiting_for_user';
  reason?: string;
}

export interface TurnFinishedEvent extends BaseAdapterEvent {
  type: 'turn_finished';
  turnId?: string;
}

export type AdapterEvent =
  | TurnStartedEvent
  | PhaseActivityEvent
  | StepProgressEvent
  | WaitingForUserEvent
  | TurnFinishedEvent;

export type SessionStatus = 'running' | 'waiting' | 'overrunning' | 'done';

export type EtaProviderStatus =
  | 'starting'
  | 'reading'
  | 'editing'
  | 'verifying'
  | 'fixing errors'
  | 'tests failing'
  | 'wrapping_up'
  | 'delegating'
  | 'working'
  | 'done';

export interface EtaPrediction {
  eta_seconds: number;
  eta_range: [number, number];
  remaining_tokens: number;
  remaining_steps: number;
  est_cost_usd: number;
  status: EtaProviderStatus;
  reason: string;
  delta_seconds: number;
  live_tok_per_s: number;
  live_tool_s: number;
  mode: string;
  speed_note?: string;
  error?: string;
}

export interface ActiveSessionView {
  tool: ToolId;
  toolDisplayName: string;
  sessionId: string;
  turnId: string;
  chatName: string;
  model: string;
  repoName: string;
  currentTask: string;
  currentPhase: Phase;
  status: SessionStatus;
  progressPct: number;
  etaSeconds: number;
  etaRange: [number, number];
  remainingTokens: number;
  remainingSteps: number;
  estCostUsd: number;
  etaStatus: EtaProviderStatus;
  etaReason: string;
  deltaSeconds: number;
  liveTokPerS: number;
  liveToolS: number;
  etaMode: string;
  speedNote?: string;
  initialEtaSeconds?: number | null;
  predictionCount?: number;
  etaMinMs: number;
  etaMaxMs: number;
  finishAtIso: string | null;
  elapsedMs: number;
  overrunMs: number;
  confidence: Confidence;
  phaseDurations: PhaseDurations;
  toolCalls: number;
  stepsCompleted: number | null;
  stepsTotal: number | null;
  startedAtIso: string;
  updatedAtIso: string;
}

export interface CompletedRunRecord {
  id: string;
  tool: ToolId;
  model: string;
  repoName: string;
  chatName: string;
  startedAtMs: number;
  finishedAtMs: number;
  activeDurationMs: number;
  predictedMidMs: number | null;
  predictedMinMs: number | null;
  predictedMaxMs: number | null;
  withinRange: boolean | null;
  accuracyScore: number | null;
  taskSize: TaskSize;
  toolCalls: number;
  phaseDurations: PhaseDurations;
}

export interface BaselineStats {
  sampleCount: number;
  p25Ms: number;
  medianMs: number;
  p75Ms: number;
  avgSecPerToolCall: number;
  phaseRatios: PhaseDurations;
  source: 'exact' | 'tool-model' | 'tool' | 'global' | 'default';
}

export interface LeaderboardRow {
  tool: ToolId;
  toolDisplayName: string;
  model: string;
  runs: number;
  medianDurationMs: number;
  p25DurationMs: number;
  p75DurationMs: number;
  secPerToolCall: number;
  accuracyPct: number | null;
}

export interface XpSummary {
  totalActiveMs: number;
  totalHours: number;
  totalXp: number;
  level: number;
  levelTitle: string;
  currentLevelXp: number;
  nextLevelXp: number;
  levelProgressPct: number;
  completedRuns: number;
}

export interface AccuracyStats {
  accuracyPct: number | null;
  withinRangePct: number | null;
  scoredCount: number;
}

export interface DashboardSnapshot {
  mode: 'live' | 'demo';
  generatedAtIso: string;
  allDoneByIso: string | null;
  activeCount: number;
  waitingCount: number;
  sessions: ActiveSessionView[];
  recentRuns: CompletedRunRecord[];
  xp: XpSummary;
  accuracy7d: AccuracyStats;
  muted: boolean;
  detectedTools: ToolId[];
}
