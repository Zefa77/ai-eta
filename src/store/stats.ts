import {
  TOOL_DISPLAY_NAMES,
  type AccuracyStats,
  type BaselineStats,
  type CompletedRunRecord,
  type LeaderboardRow,
  type PhaseDurations,
  type TaskSize,
  type ToolId,
  type XpSummary,
} from '../types.js';
import type { BaselineFilter } from './types.js';

const DEFAULT_DURATION_BY_SIZE: Record<TaskSize | 'any', { p25: number; med: number; p75: number }> = {
  quick: { p25: 25_000, med: 55_000, p75: 95_000 },
  medium: { p25: 165_000, med: 270_000, p75: 420_000 },
  long: { p25: 660_000, med: 960_000, p75: 1_380_000 },
  any: { p25: 120_000, med: 240_000, p75: 420_000 },
};

const DEFAULT_PHASE_RATIOS: PhaseDurations = {
  thinking: 0.28,
  reading: 0.22,
  coding: 0.34,
  commands: 0.16,
};

const LEVEL_TITLES = [
  'Prompt Apprentice',
  'Loop Runner',
  'Context Pilot',
  'Agent Captain',
  'Fleet Commander',
  'Chrono Architect',
  'Velocity Legend',
];

export function percentile(sortedValues: number[], p: number): number {
  if (sortedValues.length === 0) return 0;
  if (sortedValues.length === 1) return sortedValues[0];
  const idx = (sortedValues.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedValues[lo];
  const weight = idx - lo;
  return sortedValues[lo] * (1 - weight) + sortedValues[hi] * weight;
}

function summarizeGroup(
  runs: CompletedRunRecord[],
  source: BaselineStats['source']
): BaselineStats {
  const durations = runs.map((r) => r.activeDurationMs).sort((a, b) => a - b);
  const p25Ms = Math.round(percentile(durations, 0.25));
  const medianMs = Math.round(percentile(durations, 0.5));
  const p75Ms = Math.round(percentile(durations, 0.75));

  let totalToolCalls = 0;
  let totalMsForCalls = 0;
  const phaseSum: PhaseDurations = { thinking: 0, reading: 0, coding: 0, commands: 0 };

  for (const run of runs) {
    if (run.toolCalls > 0) {
      totalToolCalls += run.toolCalls;
      totalMsForCalls += run.activeDurationMs;
    }
    phaseSum.thinking += run.phaseDurations.thinking;
    phaseSum.reading += run.phaseDurations.reading;
    phaseSum.coding += run.phaseDurations.coding;
    phaseSum.commands += run.phaseDurations.commands;
  }

  const totalPhaseMs =
    phaseSum.thinking + phaseSum.reading + phaseSum.coding + phaseSum.commands;
  const phaseRatios: PhaseDurations =
    totalPhaseMs > 0
      ? {
          thinking: phaseSum.thinking / totalPhaseMs,
          reading: phaseSum.reading / totalPhaseMs,
          coding: phaseSum.coding / totalPhaseMs,
          commands: phaseSum.commands / totalPhaseMs,
        }
      : { ...DEFAULT_PHASE_RATIOS };

  const avgSecPerToolCall =
    totalToolCalls > 0 ? Number((totalMsForCalls / 1000 / totalToolCalls).toFixed(1)) : 14;

  return {
    sampleCount: runs.length,
    p25Ms: Math.max(5_000, p25Ms),
    medianMs: Math.max(10_000, medianMs),
    p75Ms: Math.max(15_000, p75Ms),
    avgSecPerToolCall,
    phaseRatios,
    source,
  };
}

export function computeBaselineFromRuns(
  allRuns: CompletedRunRecord[],
  filter: BaselineFilter
): BaselineStats {
  const sizeFiltered = filter.taskSize
    ? allRuns.filter((r) => r.taskSize === filter.taskSize)
    : allRuns;

  const candidates: Array<{
    source: BaselineStats['source'];
    matches: CompletedRunRecord[];
    minCount: number;
  }> = [];

  if (filter.tool && filter.model && filter.repoName) {
    candidates.push({
      source: 'exact',
      matches: sizeFiltered.filter(
        (r) =>
          r.tool === filter.tool &&
          r.model === filter.model &&
          r.repoName === filter.repoName
      ),
      minCount: 2,
    });
  }
  if (filter.tool && filter.model) {
    candidates.push({
      source: 'tool-model',
      matches: sizeFiltered.filter(
        (r) => r.tool === filter.tool && r.model === filter.model
      ),
      minCount: 2,
    });
  }
  if (filter.tool) {
    candidates.push({
      source: 'tool',
      matches: sizeFiltered.filter((r) => r.tool === filter.tool),
      minCount: 1,
    });
  }
  candidates.push({
    source: 'global',
    matches: sizeFiltered,
    minCount: 1,
  });

  for (const c of candidates) {
    if (c.matches.length >= c.minCount) {
      return summarizeGroup(c.matches, c.source);
    }
  }

  const fallback = DEFAULT_DURATION_BY_SIZE[filter.taskSize ?? 'any'];
  return {
    sampleCount: 0,
    p25Ms: fallback.p25,
    medianMs: fallback.med,
    p75Ms: fallback.p75,
    avgSecPerToolCall: 14,
    phaseRatios: { ...DEFAULT_PHASE_RATIOS },
    source: 'default',
  };
}

export function computeLeaderboardFromRuns(
  allRuns: CompletedRunRecord[],
  taskSize?: TaskSize
): LeaderboardRow[] {
  const filtered = taskSize
    ? allRuns.filter((r) => r.taskSize === taskSize)
    : allRuns;

  const groups = new Map<string, CompletedRunRecord[]>();
  for (const run of filtered) {
    const key = `${run.tool}::${run.model}`;
    const list = groups.get(key);
    if (list) list.push(run);
    else groups.set(key, [run]);
  }

  const rows: LeaderboardRow[] = [];
  for (const runs of groups.values()) {
    const first = runs[0];
    const durations = runs.map((r) => r.activeDurationMs).sort((a, b) => a - b);
    const totalCalls = runs.reduce((acc, r) => acc + r.toolCalls, 0);
    const totalCallMs = runs.reduce(
      (acc, r) => acc + (r.toolCalls > 0 ? r.activeDurationMs : 0),
      0
    );
    const scored = runs.filter((r) => r.accuracyScore !== null);
    const accuracyPct =
      scored.length > 0
        ? Math.round(
            scored.reduce((acc, r) => acc + (r.accuracyScore ?? 0), 0) /
              scored.length
          )
        : null;

    rows.push({
      tool: first.tool as ToolId,
      toolDisplayName: TOOL_DISPLAY_NAMES[first.tool],
      model: first.model,
      runs: runs.length,
      medianDurationMs: Math.round(percentile(durations, 0.5)),
      p25DurationMs: Math.round(percentile(durations, 0.25)),
      p75DurationMs: Math.round(percentile(durations, 0.75)),
      secPerToolCall:
        totalCalls > 0 ? Number((totalCallMs / 1000 / totalCalls).toFixed(1)) : 0,
      accuracyPct,
    });
  }

  return rows.sort((a, b) => a.medianDurationMs - b.medianDurationMs);
}

export function computeAccuracyFromRuns(
  allRuns: CompletedRunRecord[],
  windowDays: number,
  nowMs: number = Date.now()
): AccuracyStats {
  const cutoffMs = nowMs - windowDays * 24 * 60 * 60 * 1000;
  const scored = allRuns.filter(
    (r) => r.finishedAtMs >= cutoffMs && r.accuracyScore !== null
  );

  if (scored.length === 0) {
    return { accuracyPct: null, withinRangePct: null, scoredCount: 0 };
  }

  const avgScore =
    scored.reduce((acc, r) => acc + (r.accuracyScore ?? 0), 0) / scored.length;
  const within = scored.filter((r) => r.withinRange === true).length;

  return {
    accuracyPct: Math.round(avgScore),
    withinRangePct: Math.round((within / scored.length) * 100),
    scoredCount: scored.length,
  };
}

export function xpRequiredForLevel(level: number): number {
  if (level <= 1) return 0;
  return Math.round(120 * Math.pow(level - 1, 1.45));
}

export function computeXpSummary(allRuns: CompletedRunRecord[]): XpSummary {
  const totalActiveMs = allRuns.reduce((acc, r) => acc + r.activeDurationMs, 0);
  // 10 XP per active minute + 15 XP completion bonus per run
  const totalXp = Math.round((totalActiveMs / 60_000) * 10) + allRuns.length * 15;

  let level = 1;
  while (xpRequiredForLevel(level + 1) <= totalXp && level < 99) {
    level++;
  }

  const floorXp = xpRequiredForLevel(level);
  const ceilXp = xpRequiredForLevel(level + 1);
  const currentLevelXp = totalXp - floorXp;
  const nextLevelXp = Math.max(1, ceilXp - floorXp);
  const levelProgressPct = Math.min(
    100,
    Math.round((currentLevelXp / nextLevelXp) * 100)
  );
  const titleIndex = Math.min(
    LEVEL_TITLES.length - 1,
    Math.floor((level - 1) / 3)
  );

  return {
    totalActiveMs,
    totalHours: Number((totalActiveMs / 3_600_000).toFixed(1)),
    totalXp,
    level,
    levelTitle: LEVEL_TITLES[titleIndex],
    currentLevelXp,
    nextLevelXp,
    levelProgressPct,
    completedRuns: allRuns.length,
  };
}
