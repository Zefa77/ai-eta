import type { SessionTracker } from '../engine/sessionTracker.js';
import type { EtaStore } from '../store/types.js';
import { ALL_TOOLS } from '../types.js';
import {
  DEMO_SESSIONS,
  buildDemoSeedRuns,
  type DemoSessionScript,
} from './scenarios.js';

export class DemoReplayer {
  private readonly store: EtaStore;
  private readonly tracker: SessionTracker;
  private readonly onUpdate?: () => void;
  private readonly timers = new Set<NodeJS.Timeout>();
  private cycleCount = 0;
  private stopped = false;

  constructor(
    store: EtaStore,
    tracker: SessionTracker,
    opts: { onUpdate?: () => void } = {}
  ) {
    this.store = store;
    this.tracker = tracker;
    this.onUpdate = opts.onUpdate;
  }

  start(nowMs: number = Date.now()): void {
    this.stopped = false;
    this.tracker.setDetectedTools([...ALL_TOOLS]);

    for (const run of buildDemoSeedRuns(nowMs)) {
      this.store.recordRun(run);
    }

    for (const script of DEMO_SESSIONS.slice(0, 3)) {
      this.launchScript(script, nowMs);
    }

    this.onUpdate?.();
  }

  stop(): void {
    this.stopped = true;
    for (const timer of this.timers) {
      clearTimeout(timer);
    }
    this.timers.clear();
  }

  private launchScript(script: DemoSessionScript, baseNowMs: number): void {
    if (this.stopped) return;
    this.cycleCount += 1;
    const turnId = `${script.sessionId}-cycle-${this.cycleCount}`;
    const startTs = baseNowMs - script.initialElapsedMs;

    this.tracker.ingest({
      type: 'turn_started',
      tool: script.tool,
      sessionId: script.sessionId,
      turnId,
      timestampMs: startTs,
      chatName: script.chatName,
      model: script.model,
      repoName: script.repoName,
      promptSummary: script.initialTask,
    });

    // Seed realistic phase progress up to baseNowMs
    const slice = Math.round(script.initialElapsedMs / 3);
    this.tracker.ingest({
      type: 'phase_activity',
      tool: script.tool,
      sessionId: script.sessionId,
      timestampMs: startTs + slice,
      phase: 'reading',
      taskLabel: 'Reading project files',
      isToolCall: true,
    });
    this.tracker.ingest({
      type: 'phase_activity',
      tool: script.tool,
      sessionId: script.sessionId,
      timestampMs: startTs + slice * 2,
      phase: script.initialPhase,
      taskLabel: script.initialTask,
      isToolCall: true,
    });

    if (script.stepsCompleted !== null && script.stepsTotal !== null) {
      this.tracker.ingest({
        type: 'step_progress',
        tool: script.tool,
        sessionId: script.sessionId,
        timestampMs: baseNowMs,
        completed: script.stepsCompleted,
        total: script.stepsTotal,
        currentStepLabel: script.initialTask,
      });
    }

    for (const step of script.timeline) {
      const timer = setTimeout(() => {
        this.timers.delete(timer);
        if (this.stopped) return;
        const ts = Date.now();
        if (step.type === 'phase') {
          this.tracker.ingest({
            type: 'phase_activity',
            tool: script.tool,
            sessionId: script.sessionId,
            timestampMs: ts,
            phase: step.phase ?? 'coding',
            taskLabel: step.taskLabel ?? 'Working',
            isToolCall: step.isToolCall ?? true,
          });
        } else if (step.type === 'step') {
          this.tracker.ingest({
            type: 'step_progress',
            tool: script.tool,
            sessionId: script.sessionId,
            timestampMs: ts,
            completed: step.stepsCompleted ?? 1,
            total: step.stepsTotal ?? 4,
            currentStepLabel: step.taskLabel,
          });
        } else if (step.type === 'waiting') {
          this.tracker.ingest({
            type: 'waiting_for_user',
            tool: script.tool,
            sessionId: script.sessionId,
            timestampMs: ts,
            reason: step.taskLabel ?? 'Waiting for your input',
          });
        } else if (step.type === 'finish') {
          this.tracker.ingest({
            type: 'turn_finished',
            tool: script.tool,
            sessionId: script.sessionId,
            timestampMs: ts,
          });
          // Relaunch this demo tool after a brief pause so --demo stays alive indefinitely
          const restart = setTimeout(() => {
            this.timers.delete(restart);
            if (!this.stopped) {
              this.launchScript(
                { ...script, initialElapsedMs: 12_000, stepsCompleted: 1 },
                Date.now()
              );
              this.onUpdate?.();
            }
          }, 8_000);
          this.timers.add(restart);
        }
        this.onUpdate?.();
      }, step.offsetMs);

      this.timers.add(timer);
    }
  }
}
