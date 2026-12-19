import {
  TOOL_DISPLAY_NAMES,
  classifyTaskSize,
  emptyPhaseDurations,
  type ActiveSessionView,
  type AdapterEvent,
  type CompletedRunRecord,
  type Confidence,
  type DashboardSnapshot,
  type EtaPrediction,
  type Phase,
  type PhaseDurations,
  type SessionStatus,
  type ToolId,
} from '../types.js';
import type { EtaStore } from '../store/types.js';
import {
  DONE_PREDICTION,
  LocalBaselineEtaProvider,
  MockEtaProvider,
  createWarmingUpPrediction,
  scoreRunAccuracy,
  type EtaProvider,
} from './etaProvider.js';

interface LiveTurnState {
  tool: ToolId;
  sessionId: string;
  turnId: string;
  filePath?: string;
  chatName: string;
  model: string;
  repoName: string;
  currentTask: string;
  currentPhase: Phase;
  startedAtMs: number;
  lastEventAtMs: number;
  lastActiveTickAtMs: number;
  accumulatedActiveMs: number;
  isWaiting: boolean;
  isDone: boolean;
  doneAtMs: number | null;
  toolCalls: number;
  stepsCompleted: number | null;
  stepsTotal: number | null;
  phaseDurations: PhaseDurations;
  prediction: EtaPrediction | null;
  lastPredictionSyncMs: number;
  lastProviderPollMs: number;
  initialPredictedMinMs: number | null;
  initialPredictedMidMs: number | null;
  initialPredictedMaxMs: number | null;
  predictionCount: number;
}

export interface TrackerNotification {
  type: 'completed' | 'waiting';
  session: ActiveSessionView;
}

export class SessionTracker {
  private readonly store: EtaStore;
  private readonly mode: 'live' | 'demo';
  private etaProvider: EtaProvider;
  private unsubscribeProvider: () => void;
  private readonly sessions = new Map<string, LiveTurnState>();
  private readonly listeners = new Set<(event: TrackerNotification) => void>();
  private readonly detectedTools = new Set<ToolId>();
  private muted = false;
  private readonly completedLingerMs: number;
  private readonly providerPollIntervalMs: number;
  private activeClockHintMs: number | null = null;

  constructor(
    store: EtaStore,
    opts: {
      mode?: 'live' | 'demo';
      completedLingerMs?: number;
      muted?: boolean;
      etaProvider?: EtaProvider;
      providerPollIntervalMs?: number;
    } = {}
  ) {
    this.store = store;
    this.mode = opts.mode ?? 'live';
    this.completedLingerMs = opts.completedLingerMs ?? 45_000;
    this.muted = opts.muted ?? false;
    this.providerPollIntervalMs = opts.providerPollIntervalMs ?? 2_000;
    this.etaProvider =
      opts.etaProvider ??
      (this.mode === 'demo'
        ? new MockEtaProvider('mock')
        : new LocalBaselineEtaProvider(store));

    this.unsubscribeProvider = this.etaProvider.onPrediction((sessionKey, prediction) => {
      this.applyPrediction(sessionKey, prediction, this.activeClockHintMs ?? Date.now());
    });
  }

  getEtaProvider(): EtaProvider {
    return this.etaProvider;
  }

  async setEtaProvider(nextProvider: EtaProvider): Promise<void> {
    const prev = this.etaProvider;
    this.unsubscribeProvider();
    this.etaProvider = nextProvider;
    this.unsubscribeProvider = this.etaProvider.onPrediction((sessionKey, prediction) => {
      this.applyPrediction(sessionKey, prediction, this.activeClockHintMs ?? Date.now());
    });
    this.etaProvider.start();
    await prev.stop();
    const now = Date.now();
    for (const [key, state] of this.sessions.entries()) {
      if (!state.isDone) {
        this.pollProvider(key, state, now);
      }
    }
  }

  dispose(): void {
    this.unsubscribeProvider();
  }

  setDetectedTools(tools: ToolId[]): void {
    for (const t of tools) this.detectedTools.add(t);
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  setMuted(value: boolean): void {
    this.muted = value;
  }

  onNotification(cb: (event: TrackerNotification) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  ingest(event: AdapterEvent): void {
    this.detectedTools.add(event.tool);
    const key = `${event.tool}:${event.sessionId}`;
    const ts = Number.isFinite(event.timestampMs) && event.timestampMs > 0
      ? event.timestampMs
      : Date.now();

    if (event.type === 'turn_started') {
      const existing = this.sessions.get(key);
      if (existing && !existing.isDone && existing.turnId !== event.turnId) {
        this.finalizeTurn(existing, ts);
      }

      const model = cleanStr(event.model) ?? 'Unknown model';
      const repoName = cleanStr(event.repoName) ?? 'workspace';

      const state: LiveTurnState = {
        tool: event.tool,
        sessionId: event.sessionId,
        turnId: event.turnId,
        filePath: event.filePath,
        chatName: cleanStr(event.chatName) ?? `${TOOL_DISPLAY_NAMES[event.tool]} session`,
        model,
        repoName,
        currentTask: cleanStr(event.promptSummary) ?? 'Analyzing request',
        currentPhase: 'thinking',
        startedAtMs: ts,
        lastEventAtMs: ts,
        lastActiveTickAtMs: ts,
        accumulatedActiveMs: 0,
        isWaiting: false,
        isDone: false,
        doneAtMs: null,
        toolCalls: 0,
        stepsCompleted: null,
        stepsTotal: null,
        phaseDurations: emptyPhaseDurations(),
        prediction: null,
        lastPredictionSyncMs: ts,
        lastProviderPollMs: 0,
        initialPredictedMinMs: null,
        initialPredictedMidMs: null,
        initialPredictedMaxMs: null,
        predictionCount: 0,
      };
      this.sessions.set(key, state);
      this.pollProvider(key, state, ts);
      return;
    }

    let state = this.sessions.get(key);
    if (!state || state.isDone) {
      if (event.type === 'turn_finished') return;
      const syntheticTurnId = `${event.sessionId}-${ts}`;
      this.ingest({
        type: 'turn_started',
        tool: event.tool,
        sessionId: event.sessionId,
        turnId: syntheticTurnId,
        timestampMs: ts,
        filePath: event.filePath,
        chatName: event.chatName,
        model: event.model,
        repoName: event.repoName,
      });
      state = this.sessions.get(key)!;
    }

    this.applyMetadata(state, event);

    if (event.type === 'waiting_for_user') {
      this.advanceActiveClock(state, ts);
      const wasWaiting = state.isWaiting;
      state.isWaiting = true;
      state.lastEventAtMs = Math.max(state.lastEventAtMs, ts);
      state.currentTask = cleanStr(event.reason) ?? 'Waiting for your input';
      if (!wasWaiting) {
        const view = this.buildSessionView(state, ts);
        this.emit({ type: 'waiting', session: view });
      }
      return;
    }

    if (event.type === 'phase_activity') {
      if (state.isWaiting) {
        // Resuming from waiting: do NOT count idle waiting time
        state.isWaiting = false;
        state.lastActiveTickAtMs = Math.max(state.lastActiveTickAtMs, ts);
      } else {
        this.advanceActiveClock(state, ts);
      }
      state.currentPhase = event.phase;
      state.currentTask = cleanStr(event.taskLabel) ?? state.currentTask;
      if (event.isToolCall) {
        state.toolCalls += 1;
      }
      state.lastEventAtMs = Math.max(state.lastEventAtMs, ts);
      this.pollProvider(key, state, ts);
      return;
    }

    if (event.type === 'step_progress') {
      if (state.isWaiting) {
        state.isWaiting = false;
        state.lastActiveTickAtMs = Math.max(state.lastActiveTickAtMs, ts);
      } else {
        this.advanceActiveClock(state, ts);
      }
      state.stepsCompleted = Math.max(0, event.completed);
      state.stepsTotal = Math.max(1, event.total);
      if (event.currentStepLabel) {
        state.currentTask = event.currentStepLabel;
      }
      state.lastEventAtMs = Math.max(state.lastEventAtMs, ts);
      this.pollProvider(key, state, ts);
      return;
    }

    if (event.type === 'turn_finished') {
      this.finalizeTurn(state, ts);
    }
  }

  tick(nowMs: number = Date.now()): DashboardSnapshot {
    const views: ActiveSessionView[] = [];

    for (const [key, state] of this.sessions.entries()) {
      if (state.isDone && state.doneAtMs !== null) {
        if (nowMs - state.doneAtMs > this.completedLingerMs) {
          this.sessions.delete(key);
          this.etaProvider.forget(key);
          continue;
        }
      } else if (
        !state.isWaiting &&
        nowMs - state.lastProviderPollMs >= this.providerPollIntervalMs
      ) {
        this.pollProvider(key, state, nowMs);
      }
      views.push(this.buildSessionView(state, nowMs));
    }

    // Sort: running/overrunning first, then waiting, then done; newest updated first
    const order = { running: 0, overrunning: 0, waiting: 1, done: 2 };
    views.sort((a, b) => {
      const diff = order[a.status] - order[b.status];
      if (diff !== 0) return diff;
      return b.updatedAtIso.localeCompare(a.updatedAtIso);
    });

    const activeRunning = views.filter(
      (s) => s.status === 'running' || s.status === 'overrunning'
    );
    const waitingCount = views.filter((s) => s.status === 'waiting').length;

    let allDoneByIso: string | null = null;
    if (activeRunning.length >= 2) {
      let maxFinishMs = 0;
      for (const s of activeRunning) {
        if (s.finishAtIso) {
          const parsed = Date.parse(s.finishAtIso);
          if (parsed > maxFinishMs) maxFinishMs = parsed;
        }
      }
      if (maxFinishMs > 0) {
        allDoneByIso = new Date(maxFinishMs).toISOString();
      }
    }

    return {
      mode: this.mode,
      generatedAtIso: new Date(nowMs).toISOString(),
      allDoneByIso,
      activeCount: activeRunning.length,
      waitingCount,
      sessions: views,
      recentRuns: this.store.getRecentRuns(20),
      xp: this.store.getXpSummary(),
      accuracy7d: this.store.getAccuracyStats(7, nowMs),
      muted: this.muted,
      detectedTools: Array.from(this.detectedTools),
    };
  }

  private pollProvider(sessionKey: string, state: LiveTurnState, nowMs: number): void {
    state.lastProviderPollMs = nowMs;
    const liveDelta =
      !state.isWaiting && !state.isDone
        ? Math.max(0, nowMs - state.lastActiveTickAtMs)
        : 0;
    const elapsedMs = Math.round(state.accumulatedActiveMs + liveDelta);

    this.activeClockHintMs = nowMs;
    try {
      this.etaProvider.requestUpdate({
        sessionKey,
        sessionId: state.sessionId,
        filePath: state.filePath,
        elapsedMs,
        isDone: state.isDone,
        tool: state.tool,
        model: state.model,
        repoName: state.repoName,
        currentPhase: state.currentPhase,
        toolCalls: state.toolCalls,
        stepsCompleted: state.stepsCompleted,
        stepsTotal: state.stepsTotal,
        isWaiting: state.isWaiting,
      });
    } finally {
      this.activeClockHintMs = null;
    }
  }

  private applyPrediction(
    sessionKey: string,
    prediction: EtaPrediction,
    nowMs: number
  ): void {
    const state = this.sessions.get(sessionKey);
    if (!state) return;

    // Hard-sync directly to the upstream prediction (zero double-smoothing)
    state.prediction = prediction;
    state.lastPredictionSyncMs = nowMs;

    if (prediction.eta_seconds > 0 && prediction.reason !== 'warming up...' && prediction.status !== 'done') {
      state.predictionCount += 1;
    }

    if (
      state.initialPredictedMidMs === null &&
      prediction.eta_seconds > 0 &&
      prediction.status !== 'done'
    ) {
      const liveDelta =
        !state.isWaiting && !state.isDone
          ? Math.max(0, nowMs - state.lastActiveTickAtMs)
          : 0;
      const elapsedMs = Math.round(state.accumulatedActiveMs + liveDelta);
      state.initialPredictedMidMs = elapsedMs + prediction.eta_seconds * 1000;
      state.initialPredictedMinMs = elapsedMs + prediction.eta_range[0] * 1000;
      state.initialPredictedMaxMs = elapsedMs + prediction.eta_range[1] * 1000;
    }

    if (
      prediction.status === 'done' &&
      prediction.eta_seconds === 0 &&
      !state.isDone
    ) {
      this.finalizeTurn(state, nowMs);
    }
  }

  private applyMetadata(state: LiveTurnState, event: AdapterEvent): void {
    if (event.filePath) {
      state.filePath = event.filePath;
    }
    const model = cleanStr(event.model);
    if (model && (state.model === 'Unknown model' || model !== state.model)) {
      state.model = model;
    }
    const chatName = cleanStr(event.chatName);
    if (chatName) state.chatName = chatName;
    const repoName = cleanStr(event.repoName);
    if (repoName) state.repoName = repoName;
  }

  private advanceActiveClock(state: LiveTurnState, ts: number): void {
    if (state.isWaiting || state.isDone) return;
    const delta = Math.max(0, ts - state.lastActiveTickAtMs);
    if (delta > 0) {
      state.accumulatedActiveMs += delta;
      state.phaseDurations[state.currentPhase] += delta;
      state.lastActiveTickAtMs = ts;
    }
  }

  private finalizeTurn(state: LiveTurnState, ts: number): void {
    if (state.isDone) return;
    if (!state.isWaiting) {
      this.advanceActiveClock(state, ts);
    }
    state.isDone = true;
    state.isWaiting = false;
    state.doneAtMs = ts;
    state.lastEventAtMs = Math.max(state.lastEventAtMs, ts);
    state.prediction = DONE_PREDICTION(state.prediction?.mode ?? this.etaProvider.mode);
    state.lastPredictionSyncMs = ts;

    const activeDurationMs = Math.max(1_000, Math.round(state.accumulatedActiveMs));
    let withinRange: boolean | null = null;
    let accuracyScore: number | null = null;

    if (
      state.initialPredictedMinMs !== null &&
      state.initialPredictedMaxMs !== null &&
      state.initialPredictedMidMs !== null
    ) {
      const scored = scoreRunAccuracy(
        activeDurationMs,
        state.initialPredictedMinMs,
        state.initialPredictedMaxMs,
        state.initialPredictedMidMs
      );
      withinRange = scored.withinRange;
      accuracyScore = scored.accuracyScore;
    }

    const record: CompletedRunRecord = {
      id: `${state.tool}:${state.sessionId}:${state.turnId}`,
      tool: state.tool,
      model: state.model,
      repoName: state.repoName,
      chatName: state.chatName,
      startedAtMs: state.startedAtMs,
      finishedAtMs: ts,
      activeDurationMs,
      predictedMidMs: state.initialPredictedMidMs,
      predictedMinMs: state.initialPredictedMinMs,
      predictedMaxMs: state.initialPredictedMaxMs,
      withinRange,
      accuracyScore,
      taskSize: classifyTaskSize(activeDurationMs),
      toolCalls: state.toolCalls,
      phaseDurations: { ...state.phaseDurations },
    };

    this.store.recordRun(record);
    const view = this.buildSessionView(state, ts);
    this.emit({ type: 'completed', session: view });
  }

  private buildSessionView(state: LiveTurnState, nowMs: number): ActiveSessionView {
    const liveDelta =
      !state.isWaiting && !state.isDone
        ? Math.max(0, nowMs - state.lastActiveTickAtMs)
        : 0;
    const elapsedMs = Math.round(state.accumulatedActiveMs + liveDelta);
    const livePhaseDurations: PhaseDurations = {
      ...state.phaseDurations,
      [state.currentPhase]: state.phaseDurations[state.currentPhase] + liveDelta,
    };

    const pred =
      state.prediction ??
      (state.isDone
        ? DONE_PREDICTION(this.etaProvider.mode)
        : createWarmingUpPrediction(this.etaProvider.mode));

    // Local 1 Hz countdown tick between fresh provider JSON updates
    const elapsedSinceSyncSec =
      !state.isWaiting && !state.isDone && pred.eta_seconds > 0
        ? Math.max(0, Math.floor((nowMs - state.lastPredictionSyncMs) / 1000))
        : 0;

    const etaSeconds = state.isDone
      ? 0
      : Math.max(0, pred.eta_seconds - elapsedSinceSyncSec);
    const lowSec = state.isDone
      ? 0
      : Math.max(0, pred.eta_range[0] - elapsedSinceSyncSec);
    const highSec = state.isDone
      ? 0
      : Math.max(lowSec, pred.eta_range[1] - elapsedSinceSyncSec);
    const etaRange: [number, number] = [lowSec, highSec];

    let status: SessionStatus;
    if (state.isDone || pred.status === 'done') {
      status = 'done';
    } else if (state.isWaiting) {
      status = 'waiting';
    } else {
      status = 'running';
    }

    let progressPct: number;
    if (status === 'done') {
      progressPct = 100;
    } else if (etaSeconds > 0) {
      const totalMs = elapsedMs + etaSeconds * 1000;
      const ratio = totalMs > 0 ? (elapsedMs / totalMs) * 100 : 2;
      progressPct = Number(Math.min(99, Math.max(2, ratio)).toFixed(1));
    } else {
      progressPct = 2;
    }

    const finishAtIso =
      status === 'done'
        ? new Date(state.doneAtMs ?? nowMs).toISOString()
        : status === 'waiting' || etaSeconds <= 0
          ? null
          : new Date(nowMs + etaSeconds * 1000).toISOString();

    const confidence: Confidence =
      pred.eta_seconds > 0 && pred.reason !== 'warming up...'
        ? 'high'
        : status === 'done'
          ? 'high'
          : 'low';

    return {
      tool: state.tool,
      toolDisplayName: TOOL_DISPLAY_NAMES[state.tool],
      sessionId: state.sessionId,
      turnId: state.turnId,
      chatName: state.chatName,
      model: state.model,
      repoName: state.repoName,
      currentTask: state.currentTask,
      currentPhase: state.currentPhase,
      status,
      progressPct,
      etaSeconds,
      etaRange,
      remainingTokens: state.isDone ? 0 : pred.remaining_tokens,
      remainingSteps: state.isDone ? 0 : pred.remaining_steps,
      estCostUsd: state.isDone ? 0 : pred.est_cost_usd,
      etaStatus: state.isDone ? 'done' : pred.status,
      etaReason: state.isDone ? 'turn complete' : pred.reason,
      deltaSeconds: state.isDone ? 0 : pred.delta_seconds,
      liveTokPerS: pred.live_tok_per_s,
      liveToolS: pred.live_tool_s,
      etaMode: pred.mode,
      speedNote: pred.speed_note,
      initialEtaSeconds:
        state.initialPredictedMidMs !== null
          ? Math.round(state.initialPredictedMidMs / 1000)
          : null,
      predictionCount: state.predictionCount,
      etaMinMs: etaRange[0] * 1000,
      etaMaxMs: etaRange[1] * 1000,
      finishAtIso,
      elapsedMs,
      overrunMs: 0,
      confidence,
      phaseDurations: livePhaseDurations,
      toolCalls: state.toolCalls,
      stepsCompleted: state.stepsCompleted,
      stepsTotal: state.stepsTotal,
      startedAtIso: new Date(state.startedAtMs).toISOString(),
      updatedAtIso: new Date(state.lastEventAtMs).toISOString(),
    };
  }

  private emit(event: TrackerNotification): void {
    for (const cb of this.listeners) {
      try {
        cb(event);
      } catch {
        // Isolate notification listener failures
      }
    }
  }
}

function cleanStr(val?: string): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}
