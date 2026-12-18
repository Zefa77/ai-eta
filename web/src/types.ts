export type ToolId =
  | 'antigravity'
  | 'codex'
  | 'claude-code'
  | 'gemini-cli'
  | 'cursor';

export type Phase = 'thinking' | 'reading' | 'coding' | 'commands';
export type TaskSize = 'quick' | 'medium' | 'long';
export type Confidence = 'low' | 'medium' | 'high';
export type SessionStatus = 'running' | 'waiting' | 'overrunning' | 'done';

export type EtaProviderStatus =
  | 'starting'
  | 'reading'
  | 'editing'
  | 'verifying'
  | 'done';

export type PhaseDurations = Record<Phase, number>;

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

export interface EstimateResponse {
  sampleCount: number;
  p25Ms: number;
  medianMs: number;
  p75Ms: number;
  avgSecPerToolCall: number;
  phaseRatios: PhaseDurations;
  source: 'exact' | 'tool-model' | 'tool' | 'global' | 'default';
  confidence: Confidence;
}

export interface OptionsResponse {
  tools: ToolId[];
  models: string[];
  repos: string[];
}
