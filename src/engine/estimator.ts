import type { BaselineStats, Confidence, SessionStatus } from '../types.js';

export interface EstimateInput {
  elapsedMs: number;
  nowMs: number;
  status: 'running' | 'waiting' | 'done';
  previousProgressPct: number;
  toolCalls: number;
  stepsCompleted: number | null;
  stepsTotal: number | null;
}

export interface EstimateOutput {
  status: SessionStatus;
  progressPct: number;
  etaMinMs: number;
  etaMaxMs: number;
  predictedMidMs: number;
  finishAtIso: string | null;
  overrunMs: number;
  confidence: Confidence;
}

export function computeConfidence(
  baseline: BaselineStats,
  hasSteps: boolean
): Confidence {
  if (baseline.sampleCount >= 10 || (baseline.sampleCount >= 5 && hasSteps)) {
    return 'high';
  }
  if (baseline.sampleCount >= 3 || hasSteps) {
    return 'medium';
  }
  return 'low';
}

export function computeEstimate(
  input: EstimateInput,
  baseline: BaselineStats
): EstimateOutput {
  const hasSteps =
    input.stepsTotal !== null &&
    input.stepsTotal > 0 &&
    input.stepsCompleted !== null;
  const confidence = computeConfidence(baseline, hasSteps);

  if (input.status === 'done') {
    return {
      status: 'done',
      progressPct: 100,
      etaMinMs: 0,
      etaMaxMs: 0,
      predictedMidMs: Math.max(input.elapsedMs, baseline.medianMs),
      finishAtIso: new Date(input.nowMs).toISOString(),
      overrunMs: 0,
      confidence,
    };
  }

  // Blend historical baseline with live step progress when available
  let expectedTotalMid = Math.max(15_000, baseline.medianMs);
  let expectedTotalMin = Math.max(10_000, Math.min(baseline.p25Ms, expectedTotalMid * 0.8));
  let expectedTotalMax = Math.max(expectedTotalMid * 1.25, baseline.p75Ms);

  if (hasSteps && input.stepsCompleted! > 0 && input.stepsTotal! > 0) {
    const ratio = Math.min(0.98, Math.max(0.05, input.stepsCompleted! / input.stepsTotal!));
    const stepProjectedTotal = input.elapsedMs / ratio;
    const stepWeight = Math.min(0.75, 0.35 + ratio * 0.4);
    expectedTotalMid =
      expectedTotalMid * (1 - stepWeight) + stepProjectedTotal * stepWeight;
    const spread = Math.max(0.15, (1 - ratio) * 0.35);
    expectedTotalMin = Math.max(input.elapsedMs, expectedTotalMid * (1 - spread));
    expectedTotalMax = Math.max(expectedTotalMid * (1 + spread), expectedTotalMin + 10_000);
  } else if (input.toolCalls >= 3 && baseline.avgSecPerToolCall > 0) {
    // Pace-adjusted blend when we have active tool calls but no explicit step list
    const observedSecPerCall = input.elapsedMs / 1000 / input.toolCalls;
    const paceRatio = Math.min(1.6, Math.max(0.6, observedSecPerCall / baseline.avgSecPerToolCall));
    const adjustedMid = baseline.medianMs * (0.8 + 0.2 * paceRatio);
    expectedTotalMid = Math.max(15_000, adjustedMid);
    expectedTotalMin = Math.max(10_000, expectedTotalMid * 0.78);
    expectedTotalMax = Math.max(expectedTotalMid * 1.3, expectedTotalMin + 15_000);
  }

  if (input.status === 'waiting') {
    const rawPct = Math.min(94, Math.max(2, (input.elapsedMs / expectedTotalMid) * 100));
    const progressPct = Number(
      Math.max(input.previousProgressPct, rawPct).toFixed(1)
    );
    const remMin = Math.max(5_000, expectedTotalMin - input.elapsedMs);
    const remMax = Math.max(remMin + 10_000, expectedTotalMax - input.elapsedMs);
    return {
      status: 'waiting',
      progressPct,
      etaMinMs: Math.round(remMin),
      etaMaxMs: Math.round(remMax),
      predictedMidMs: Math.round(expectedTotalMid),
      finishAtIso: null,
      overrunMs: 0,
      confidence,
    };
  }

  // Overrun handling: monotonic ease toward 95-98%, never freezes at 00:00
  if (input.elapsedMs > expectedTotalMax) {
    const overrunMs = Math.round(input.elapsedMs - expectedTotalMax);
    const ease = 1 - Math.exp(-overrunMs / Math.max(60_000, expectedTotalMid * 0.6));
    const targetPct = 95 + 3 * ease; // smoothly approaches 98%
    const progressPct = Number(
      Math.min(98, Math.max(input.previousProgressPct, targetPct)).toFixed(1)
    );
    const tailMin = Math.max(15_000, Math.round(expectedTotalMid * 0.08));
    const tailMax = Math.max(45_000, Math.round(expectedTotalMid * 0.22));
    return {
      status: 'overrunning',
      progressPct,
      etaMinMs: tailMin,
      etaMaxMs: tailMax,
      predictedMidMs: Math.round(expectedTotalMid),
      finishAtIso: new Date(input.nowMs + (tailMin + tailMax) / 2).toISOString(),
      overrunMs,
      confidence,
    };
  }

  const timeProgress = (input.elapsedMs / expectedTotalMid) * 100;
  const stepProgress =
    hasSteps && input.stepsTotal! > 0
      ? (input.stepsCompleted! / input.stepsTotal!) * 100
      : null;

  const blendedPct =
    stepProgress !== null ? stepProgress * 0.65 + timeProgress * 0.35 : timeProgress;
  const clampedPct = Math.min(94.9, Math.max(1, blendedPct));
  const progressPct = Number(
    Math.max(input.previousProgressPct, clampedPct).toFixed(1)
  );

  const etaMinMs = Math.max(5_000, Math.round(expectedTotalMin - input.elapsedMs));
  const etaMaxMs = Math.max(
    etaMinMs + 10_000,
    Math.round(expectedTotalMax - input.elapsedMs)
  );
  const midRemaining = Math.round((etaMinMs + etaMaxMs) / 2);

  return {
    status: 'running',
    progressPct,
    etaMinMs,
    etaMaxMs,
    predictedMidMs: Math.round(expectedTotalMid),
    finishAtIso: new Date(input.nowMs + midRemaining).toISOString(),
    overrunMs: 0,
    confidence,
  };
}

export function scoreRunAccuracy(
  actualMs: number,
  minMs: number,
  maxMs: number,
  midMs: number
): { withinRange: boolean; accuracyScore: number } {
  const safeActual = Math.max(1, actualMs);
  const safeMid = Math.max(1, midMs);
  const withinRange = safeActual >= minMs && safeActual <= maxMs;
  const relErr = Math.abs(safeActual - safeMid) / Math.max(safeActual, safeMid);
  const baseScore = Math.max(0, Math.min(100, Math.round((1 - relErr) * 100)));
  // Reward predictions where actual landed inside the honest range
  const accuracyScore = withinRange ? Math.max(85, baseScore) : baseScore;
  return { withinRange, accuracyScore };
}
