import {
  TOOL_DISPLAY_NAMES,
  classifyTaskSize,
  emptyPhaseDurations,
  type ActiveSessionView,
  type AdapterEvent,
  type CompletedRunRecord,
  type DashboardSnapshot,
  type Phase,
  type PhaseDurations,
  type ToolId,
} from '../types.js';
import type { EtaStore } from '../store/types.js';
import { computeEstimate, scoreRunAccuracy } from './estimator.js';

interface LiveTurnState {
  tool: ToolId;
  sessionId: string;
  turnId: string;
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
  progressPct: number;
  toolCalls: number;
  stepsCompleted: number | null;
  stepsTotal: number | null;
  phaseDurations: PhaseDurations;
  initialPredictedMinMs: number | null;
  initialPredictedMidMs: number | null;
  initialPredictedMaxMs: number | null;
}

export interface TrackerNotification {
  type: 'completed' | 'waiting';
  session: ActiveSessionView;
}

export class SessionTracker {
  private readonly store: EtaStore;
  private readonly mode: 'live' | 'demo';
  private readonly sessions = new Map<string, LiveTurnState>();
  private readonly listeners = new Set<(event: TrackerNotification) => void>();
  private readonly detectedTools = new Set<ToolId>();
  private muted = false;
  private readonly completedLingerMs: number;

  constructor(
    store: EtaStore,
    opts: { mode?: 'live' | 'demo'; completedLingerMs?: number; muted?: boolean } = {}
  ) {
    this.store = store;
    this.mode = opts.mode ?? 'live';
    this.completedLingerMs = opts.completedLingerMs ?? 45_000;
    this.muted = opts.muted ?? false;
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
      const baseline = this.store.getBaseline({
        tool: event.tool,
        model: model === 'Unknown model' ? undefined : model,
        repoName: repoName === 'workspace' ? undefined : repoName,
      });

      const state: LiveTurnState = {
        tool: event.tool,
        sessionId: event.sessionId,
        turnId: event.turnId,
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
        progressPct: 2,
        toolCalls: 0,
        stepsCompleted: null,
        stepsTotal: null,
        phaseDurations: emptyPhaseDurations(),
        initialPredictedMinMs: baseline.p25Ms,
        initialPredictedMidMs: baseline.medianMs,
        initialPredictedMaxMs: baseline.p75Ms,
      };
      this.sessions.set(key, state);
      return;
    }

    let state = this.sessions.get(key);
    if (!state || state.isDone) {
      if (event.type === 'turn_finished') return;
      // Implicitly start a turn if we attached mid-session
      const syntheticTurnId = `${event.sessionId}-${ts}`;
      this.ingest({
        type: 'turn_started',
        tool: event.tool,
        sessionId: event.sessionId,
        turnId: syntheticTurnId,
        timestampMs: ts,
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
          continue;
        }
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

  private applyMetadata(state: LiveTurnState, event: AdapterEvent): void {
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
    state.progressPct = 100;
    state.lastEventAtMs = Math.max(state.lastEventAtMs, ts);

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

    const baseline = this.store.getBaseline({
      tool: state.tool,
      model: state.model === 'Unknown model' ? undefined : state.model,
      repoName: state.repoName === 'workspace' ? undefined : state.repoName,
    });

    const est = computeEstimate(
      {
        elapsedMs,
        nowMs,
        status: state.isDone ? 'done' : state.isWaiting ? 'waiting' : 'running',
        previousProgressPct: state.progressPct,
        toolCalls: state.toolCalls,
        stepsCompleted: state.stepsCompleted,
        stepsTotal: state.stepsTotal,
      },
      baseline
    );

    state.progressPct = est.progressPct;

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
      status: est.status,
      progressPct: est.progressPct,
      etaMinMs: est.etaMinMs,
      etaMaxMs: est.etaMaxMs,
      finishAtIso: est.finishAtIso,
      elapsedMs,
      overrunMs: est.overrunMs,
      confidence: est.confidence,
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
