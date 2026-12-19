import { formatModelDisplayName } from '../engine/etaProvider.js';
import {
  AGENT_ETA_REPO_WEB,
  DEFAULT_HF_REPO,
  type ActiveModelSetting,
  type ModelStatusView,
} from '../models/manager.js';
import type {
  ActiveSessionView,
  CompletedRunRecord,
  DashboardSnapshot,
} from '../types.js';
import { LYNX_BACKDROP_CHARS, LYNX_BACKDROP_TONES } from './lynxBackdrop.js';

export type TuiTab = 'live' | 'history' | 'models';

export interface TuiViewState {
  activeTab: TuiTab;
  selectedSessionIdx: number;
  inspectSession: boolean;
  selectedHistoryIdx: number;
  selectedModelIdx: number;
  models: ModelStatusView[];
  activeModelSetting: ActiveModelSetting;
  activeEtaMode: string;
  modelBusy: boolean;
  statusBanner: string | null;
}

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';

// Snow Country palette (#D6DADF -> #C7CDD4 -> #99A2AC -> #596068 -> #252A32)
const FG_WHITE = '\x1b[38;2;246;248;251m';
const FG_SECONDARY = '\x1b[38;2;214;218;223m';
const FG_MUTED = '\x1b[38;2;153;162;172m';
const FG_HAIRLINE = '\x1b[38;2;118;126;136m';
const FG_ICE_BRIGHT = '\x1b[38;2;165;230;255m';
const FG_ICE_CORE = '\x1b[38;2;96;205;252m';
const FG_ROSE = '\x1b[38;2;251;113;133m';
const FG_ROSE_SOFT = '\x1b[38;2;253;164;175m';
const FG_AMBER = '\x1b[38;2;251;191;36m';
const FG_EMERALD = '\x1b[38;2;74;222;128m';
const FG_TRACK = '\x1b[38;2;89;96;104m';

const BG_GRADIENT_STOPS: ReadonlyArray<[number, number, number]> = [
  [89, 96, 104],
  [68, 74, 82],
  [50, 56, 65],
  [37, 42, 50],
  [24, 28, 34],
];

const LYNX_GRADIENT_STOPS: ReadonlyArray<[number, number, number]> = [
  [184, 191, 200],
  [153, 162, 172],
  [120, 128, 138],
  [92, 100, 110],
];

const FG_WATERMARK_GLOW = '\x1b[38;2;214;218;223m';

const ICE_STOPS = [
  '\x1b[38;2;56;152;212m',
  '\x1b[38;2;72;176;232m',
  '\x1b[38;2;96;200;248m',
  '\x1b[38;2;130;218;252m',
  '\x1b[38;2;175;234;255m',
  '\x1b[38;2;214;238;252m',
];

const ROSE_STOPS = [
  '\x1b[38;2;190;18;60m',
  '\x1b[38;2;225;29;72m',
  '\x1b[38;2;244;63;94m',
  '\x1b[38;2;251;113;133m',
  '\x1b[38;2;253;164;175m',
  '\x1b[38;2;254;205;211m',
];

const ANSI_RE = /\x1b\[[0-9;]*m/g;

function lerpRgb(
  stops: ReadonlyArray<[number, number, number]>,
  t: number
): [number, number, number] {
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const a = stops[idx];
  const b = stops[idx + 1];
  return [
    Math.round(a[0] + (b[0] - a[0]) * frac),
    Math.round(a[1] + (b[1] - a[1]) * frac),
    Math.round(a[2] + (b[2] - a[2]) * frac),
  ];
}

function rowBgAnsi(rowIdx: number, totalRows: number): string {
  const t = totalRows > 1 ? rowIdx / (totalRows - 1) : 0;
  const [r, g, b] = lerpRgb(BG_GRADIENT_STOPS, t);
  return `\x1b[48;2;${r};${g};${b}m`;
}

function lynxBodyAnsi(wmIdx: number, wmTotal: number): string {
  const t = wmTotal > 1 ? wmIdx / (wmTotal - 1) : 0;
  const [r, g, b] = lerpRgb(LYNX_GRADIENT_STOPS, t);
  return `\x1b[38;2;${r};${g};${b}m`;
}

export function stripAnsi(text: string): string {
  return text.replace(ANSI_RE, '');
}

function visibleLen(text: string): number {
  return stripAnsi(text).length;
}

function truncatePlain(text: string, maxLen: number): string {
  const clean = text.replace(/[\r\n\t]+/g, ' ').replace(/[\x00-\x1f\x7f]/g, '');
  if (maxLen <= 1) return '';
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1))}…`;
}

function wrapPlain(text: string, maxLen: number): string[] {
  if (maxLen <= 4) return [truncatePlain(text, Math.max(2, maxLen))];
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    if (!cur) {
      cur = word.length > maxLen ? truncatePlain(word, maxLen) : word;
    } else if (cur.length + 1 + word.length <= maxLen) {
      cur = `${cur} ${word}`;
    } else {
      lines.push(cur);
      cur = word.length > maxLen ? truncatePlain(word, maxLen) : word;
    }
  }
  if (cur) lines.push(cur);
  return lines.length > 0 ? lines : [''];
}

function padRightVisible(text: string, width: number): string {
  const len = visibleLen(text);
  if (len >= width) return text;
  return text + ' '.repeat(width - len);
}

function splitRow(left: string, right: string, width: number): string {
  const gap = Math.max(1, width - visibleLen(left) - visibleLen(right));
  return `${left}${' '.repeat(gap)}${right}`;
}

interface StyledCell {
  ch: string;
  ansi: string;
}

function parseStyledCells(text: string, width: number): StyledCell[] {
  const cells: StyledCell[] = [];
  let activeAnsi = '';
  let i = 0;

  while (i < text.length && cells.length < width) {
    if (text[i] === '\x1b' && text[i + 1] === '[') {
      const mIdx = text.indexOf('m', i + 2);
      if (mIdx !== -1) {
        const seq = text.slice(i, mIdx + 1);
        activeAnsi = seq === RESET ? '' : activeAnsi + seq;
        i = mIdx + 1;
        continue;
      }
    }
    cells.push({ ch: text[i], ansi: activeAnsi });
    i++;
  }

  while (cells.length < width) {
    cells.push({ ch: ' ', ansi: '' });
  }
  return cells;
}

function renderCellsWithBg(cells: StyledCell[], bgAnsi: string): string {
  let out = bgAnsi;
  let currentAnsi = '';
  for (const cell of cells) {
    if (cell.ansi !== currentAnsi) {
      out += cell.ansi === '' ? `${RESET}${bgAnsi}` : `${RESET}${bgAnsi}${cell.ansi}`;
      currentAnsi = cell.ansi;
    }
    out += cell.ch;
  }
  return `${out}${RESET}`;
}

function compositeZoneCells(
  content: string,
  zoneWidth: number,
  wmChars: string | null,
  wmTones: string | null,
  wmBodyAnsi: string
): StyledCell[] {
  const cells = parseStyledCells(content, zoneWidth);
  if (!wmChars || !wmTones) {
    return cells;
  }

  const wmWidth = wmChars.length;
  const startCol = Math.floor((zoneWidth - wmWidth) / 2);

  const origBusy = cells.map((c) => c.ch !== ' ');
  const isProtected = (col: number): boolean => {
    if (origBusy[col]) return true;
    const leftBusy = col > 0 && origBusy[col - 1];
    const rightBusy = col < zoneWidth - 1 && origBusy[col + 1];
    return leftBusy || rightBusy;
  };

  for (let col = 0; col < zoneWidth; col++) {
    const wmIdx = col - startCol;
    const wmChar = wmIdx >= 0 && wmIdx < wmWidth ? wmChars[wmIdx] : ' ';
    const wmTone = wmIdx >= 0 && wmIdx < wmWidth ? wmTones[wmIdx] : ' ';
    if (!isProtected(col) && wmChar !== ' ') {
      cells[col] = {
        ch: wmChar,
        ansi: wmTone === 'e' ? FG_WATERMARK_GLOW : wmBodyAnsi,
      };
    }
  }

  return cells;
}

export function formatDurationShort(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remM = mins % 60;
    return `${hrs}h ${remM}m`;
  }
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function formatEtaHuman(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const remS = s % 60;
  if (m < 60) return remS > 0 ? `${m}m ${String(remS).padStart(2, '0')}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM > 0 ? `${h}h ${remM}m` : `${h}h`;
}

export function formatEtaShort(minMs: number, maxMs: number): string {
  if (maxMs < 90_000) {
    const lo = Math.max(5, Math.round(minMs / 1000));
    const hi = Math.max(lo + 5, Math.round(maxMs / 1000));
    return `${lo}–${hi}s left`;
  }
  const minM = Math.max(1, Math.round(minMs / 60_000));
  const maxM = Math.max(minM, Math.round(maxMs / 60_000));
  return minM === maxM ? `~${minM}m left` : `${minM}–${maxM}m left`;
}

export function formatWallClock(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function renderSmoothBar(
  progressPct: number,
  barWidth: number,
  status: ActiveSessionView['status']
): string {
  const clamped = Math.min(100, Math.max(0, progressPct));
  const exactFilled = (clamped / 100) * barWidth;
  const fullCells = Math.floor(exactFilled);
  const hasHalf = exactFilled - fullCells >= 0.35 && fullCells < barWidth;
  const stops = status === 'overrunning' ? ROSE_STOPS : ICE_STOPS;

  let out = '';
  for (let i = 0; i < barWidth; i++) {
    if (i < fullCells) {
      if (status === 'done') {
        out += `${FG_EMERALD}━${RESET}`;
      } else if (status === 'waiting') {
        out += `${FG_AMBER}━${RESET}`;
      } else {
        const stopIdx = Math.min(
          stops.length - 1,
          Math.floor((i / Math.max(1, fullCells - 1)) * (stops.length - 1))
        );
        out += `${stops[stopIdx]}━${RESET}`;
      }
    } else if (i === fullCells && hasHalf) {
      const tip =
        status === 'done'
          ? FG_EMERALD
          : status === 'waiting'
            ? FG_AMBER
            : stops[stops.length - 1];
      out += `${tip}╸${RESET}`;
    } else {
      out += `${FG_TRACK}─${RESET}`;
    }
  }
  return out;
}

function statusBadgeColor(status: ActiveSessionView['etaStatus']): string {
  if (status === 'fixing errors' || status === 'tests failing') return FG_ROSE_SOFT;
  if (status === 'done' || status === 'wrapping_up') return FG_EMERALD;
  if (status === 'verifying') return FG_AMBER;
  return FG_ICE_CORE;
}

function renderThickBar(
  progressPct: number,
  barWidth: number,
  status: ActiveSessionView['status']
): string {
  const clamped = Math.min(100, Math.max(0, progressPct));
  const exactFilled = (clamped / 100) * barWidth;
  const fullCells = Math.floor(exactFilled);
  const hasHalf = exactFilled - fullCells >= 0.35 && fullCells < barWidth;
  const stops = status === 'overrunning' ? ROSE_STOPS : ICE_STOPS;

  let out = '';
  for (let i = 0; i < barWidth; i++) {
    if (i < fullCells) {
      if (status === 'done') {
        out += `${FG_EMERALD}█${RESET}`;
      } else if (status === 'waiting') {
        out += `${FG_AMBER}█${RESET}`;
      } else {
        const stopIdx = Math.min(
          stops.length - 1,
          Math.floor((i / Math.max(1, fullCells - 1)) * (stops.length - 1))
        );
        out += `${stops[stopIdx]}█${RESET}`;
      }
    } else if (i === fullCells && hasHalf) {
      const tip =
        status === 'done'
          ? FG_EMERALD
          : status === 'waiting'
            ? FG_AMBER
            : stops[stops.length - 1];
      out += `${tip}▌${RESET}`;
    } else {
      out += `${FG_TRACK}░${RESET}`;
    }
  }
  return out;
}

function renderHeroSessionCard(s: ActiveSessionView, colWidth: number): string[] {
  const pctNum = Math.round(s.progressPct);
  const pctColor =
    s.status === 'done'
      ? FG_EMERALD
      : s.status === 'waiting'
        ? FG_AMBER
        : s.status === 'overrunning'
          ? FG_ROSE
          : FG_ICE_BRIGHT;

  const pulse = Math.floor(s.elapsedMs / 1000) % 2 === 0 ? '●' : '◉';
  const liveTag =
    s.status === 'done'
      ? `${FG_EMERALD}${BOLD}✓ DONE${RESET}`
      : s.status === 'waiting'
        ? `${FG_AMBER}${BOLD}⏸ WAITING${RESET}`
        : s.status === 'overrunning'
          ? `${FG_ROSE}${BOLD}${pulse} OVERRUNNING${RESET}`
          : s.etaSeconds === 0 && s.etaReason === 'warming up...'
            ? `${FG_AMBER}${BOLD}${pulse} ESTIMATING${RESET}`
            : `${FG_ICE_BRIGHT}${BOLD}${pulse} LIVE${RESET}`;

  const modelLabel = truncatePlain(s.model, Math.min(24, Math.floor(colWidth * 0.42)));
  const titleMax = Math.max(12, colWidth - visibleLen(liveTag) - modelLabel.length - 6);
  const titleLeft = `${FG_ICE_BRIGHT}${BOLD}▸ ${s.toolDisplayName}${RESET} ${FG_MUTED}·${RESET} ${FG_WHITE}${truncatePlain(s.chatName, Math.max(8, titleMax - s.toolDisplayName.length - 3))}${RESET}`;
  const titleRight = `${liveTag}  ${FG_MUTED}${modelLabel}${RESET}`;
  const row1 = splitRow(titleLeft, titleRight, colWidth);

  // Row 2: BIG unmistakable ETA + BIG Percentage Done + Wall-clock finish
  let heroLeft: string;
  if (s.status === 'done') {
    heroLeft = `${FG_EMERALD}${BOLD}FINISHED IN ${formatDurationShort(s.elapsedMs)}${RESET}`;
  } else if (s.status === 'waiting') {
    heroLeft = `${FG_AMBER}${BOLD}PAUSED — WAITING FOR YOUR INPUT${RESET}`;
  } else if (s.status === 'overrunning') {
    const overM = Math.max(1, Math.round(s.overrunMs / 60_000));
    heroLeft = `${FG_ROSE}${BOLD}OVERRUNNING (+${overM}m)${RESET}  ${FG_MUTED}elapsed ${formatDurationShort(s.elapsedMs)}${RESET}`;
  } else if (s.etaSeconds === 0 && s.etaReason === 'warming up...') {
    heroLeft = `${FG_AMBER}${BOLD}INITIAL ESTIMATE…${RESET}  ${FG_MUTED}reading prompt & tool activity${RESET}`;
  } else {
    const [lo, hi] = s.etaRange;
    const deltaTag =
      s.deltaSeconds > 0
        ? `  ${FG_ROSE_SOFT}${BOLD}+${formatEtaHuman(s.deltaSeconds)}${RESET}`
        : s.deltaSeconds < 0
          ? `  ${FG_EMERALD}${BOLD}-${formatEtaHuman(Math.abs(s.deltaSeconds))}${RESET}`
          : '';
    heroLeft = `${FG_WHITE}${BOLD}ETA  ${FG_ICE_BRIGHT}${formatEtaHuman(s.etaSeconds)}${RESET}${deltaTag}  ${FG_MUTED}[${formatEtaHuman(lo)}–${formatEtaHuman(hi)}]${RESET}`;
  }

  const finishPart =
    s.finishAtIso && s.status !== 'done' && s.status !== 'waiting'
      ? ` ${FG_MUTED}· ~${formatWallClock(s.finishAtIso)}${RESET}`
      : '';
  const heroRight = `${BOLD}${pctColor}${pctNum}% DONE${RESET}${finishPart}`;
  const row2 = splitRow(heroLeft, heroRight, colWidth);

  // Row 3: Thick full-width progress bar
  const row3 = renderThickBar(s.progressPct, colWidth, s.status);

  // Row 4: Initial Guess -> Educated / Refined Estimate progression
  const predCount = s.predictionCount ?? (s.etaSeconds > 0 ? 2 : 0);
  const isInitialStage =
    s.status === 'running' &&
    s.etaSeconds > 0 &&
    predCount <= 1 &&
    s.toolCalls < 2 &&
    s.elapsedMs < 15_000;

  let thoughtRow: string;
  if (s.status === 'done') {
    thoughtRow = `${FG_EMERALD}COMPLETED${RESET}  ${FG_SECONDARY}Finished in ${formatDurationShort(s.elapsedMs)} · ${s.toolCalls} tool calls${RESET}`;
  } else if (s.status === 'waiting') {
    thoughtRow = `${FG_AMBER}PAUSED${RESET}  ${FG_SECONDARY}Timer paused until you reply · ${pctNum}% through turn${RESET}`;
  } else if (s.status === 'overrunning') {
    const overM = Math.max(1, Math.round(s.overrunMs / 60_000));
    thoughtRow = `${FG_ROSE_SOFT}Overrunning (+${overM}m)${RESET}  ${FG_MUTED}Taking longer than initial estimate · still active${RESET}`;
  } else if (s.etaSeconds === 0 && s.etaReason === 'warming up...') {
    thoughtRow = `${FG_AMBER}INITIAL GUESS${RESET}  ${FG_SECONDARY}Warming up estimate — will refine once tools run${RESET}`;
  } else if (isInitialStage) {
    thoughtRow = `${FG_AMBER}${BOLD}INITIAL GUESS${RESET}  ${FG_SECONDARY}~${formatEtaHuman(s.etaSeconds)} · refining into educated estimate as tools run…${RESET}`;
  } else {
    const currentTotalSec = Math.round(s.elapsedMs / 1000) + s.etaSeconds;
    const initSec = s.initialEtaSeconds ?? null;
    if (initSec !== null && Math.abs(currentTotalSec - initSec) >= 5) {
      const diff = currentTotalSec - initSec;
      const diffText =
        diff > 0
          ? `${FG_ROSE_SOFT}+${formatEtaHuman(diff)}${RESET}`
          : `${FG_EMERALD}-${formatEtaHuman(Math.abs(diff))}${RESET}`;
      thoughtRow = `${FG_ICE_CORE}${BOLD}REFINED ETA${RESET}   ${FG_SECONDARY}Started ~${formatEtaHuman(initSec)} → now ~${formatEtaHuman(currentTotalSec)} total (${diffText})${RESET}`;
    } else {
      thoughtRow = `${FG_ICE_CORE}${BOLD}REFINED ETA${RESET}   ${FG_SECONDARY}Educated from ${s.toolCalls} tools & ${s.liveTokPerS.toFixed(0)} tok/s live speed${RESET}`;
    }
  }
  const row4 = truncatePlain(stripAnsi(thoughtRow), colWidth).length < stripAnsi(thoughtRow).length
    ? `${FG_ICE_CORE}${truncatePlain(stripAnsi(thoughtRow), colWidth)}${RESET}`
    : thoughtRow;

  // Row 5: Live activity + remaining tokens/steps/cost
  const stageLabel = s.status === 'done' ? 'done' : s.etaStatus;
  const phaseTag = `${statusBadgeColor(s.etaStatus)}${stageLabel}${RESET}`;
  const metricsRight =
    s.status === 'done'
      ? `${FG_MUTED}elapsed ${formatDurationShort(s.elapsedMs)}${RESET}`
      : `${FG_MUTED}${s.remainingTokens > 0 ? `${(s.remainingTokens / 1000).toFixed(1)}k tok · ` : ''}${s.remainingSteps} steps · $${s.estCostUsd.toFixed(2)}${RESET}`;
  const maxTask = Math.max(10, colWidth - visibleLen(metricsRight) - stageLabel.length - 5);
  const reasonText = s.etaReason || s.currentTask;
  const row5Left = `${phaseTag} ${FG_MUTED}· ${truncatePlain(reasonText, maxTask)}${RESET}`;
  const row5 = splitRow(row5Left, metricsRight, colWidth);

  return [row1, row2, row3, row4, row5];
}

function renderCompactSession(
  s: ActiveSessionView,
  colWidth: number,
  selected: boolean,
  interactive: boolean
): string[] {
  const prefix = interactive ? (selected ? `${FG_ICE_BRIGHT}${BOLD}▸ ${RESET}` : '  ') : '';
  const innerWidth = interactive ? Math.max(24, colWidth - 2) : colWidth;

  const pct = `${Math.round(s.progressPct)}%`;
  const pctColor =
    s.status === 'done'
      ? FG_EMERALD
      : s.status === 'waiting'
        ? FG_AMBER
        : s.status === 'overrunning'
          ? FG_ROSE
          : FG_ICE_BRIGHT;

  const pctRight = `${BOLD}${pctColor}${pct}${RESET}`;
  const maxTitleLeft = Math.max(14, innerWidth - visibleLen(pctRight) - 3);
  const titlePlain = `${s.toolDisplayName} · ${s.chatName}`;
  const nameColor = selected ? FG_ICE_BRIGHT : FG_WHITE;
  const leftTitle =
    titlePlain.length <= maxTitleLeft
      ? `${BOLD}${nameColor}${s.toolDisplayName}${RESET} ${FG_MUTED}·${RESET} ${FG_SECONDARY}${s.chatName}${RESET}`
      : `${BOLD}${nameColor}${s.toolDisplayName}${RESET} ${FG_MUTED}·${RESET} ${FG_SECONDARY}${truncatePlain(s.chatName, Math.max(8, maxTitleLeft - s.toolDisplayName.length - 3))}${RESET}`;

  const row1 = `${prefix}${splitRow(leftTitle, pctRight, innerWidth)}`;

  let etaRight: string;
  if (s.status === 'done') {
    etaRight = `${FG_EMERALD}${BOLD}✓ Done${RESET} ${FG_SECONDARY}${formatDurationShort(s.elapsedMs)}${RESET}`;
  } else if (s.status === 'waiting') {
    etaRight = `${FG_AMBER}${BOLD}Waiting for you${RESET}`;
  } else if (s.status === 'overrunning') {
    const overM = Math.max(1, Math.round(s.overrunMs / 60_000));
    etaRight = `${FG_ROSE_SOFT}Overrunning (+${overM}m)${RESET}`;
  } else if (s.etaSeconds === 0 && s.etaReason === 'warming up...') {
    etaRight = `${FG_MUTED}warming up...${RESET}`;
  } else {
    const deltaTag =
      s.deltaSeconds > 0
        ? ` ${FG_ROSE_SOFT}+${s.deltaSeconds}s${RESET}`
        : s.deltaSeconds < 0
          ? ` ${FG_EMERALD}${s.deltaSeconds}s${RESET}`
          : '';
    const [lo, hi] = s.etaRange;
    etaRight = `${FG_WHITE}${formatEtaHuman(s.etaSeconds)}${RESET}${deltaTag} ${FG_MUTED}[${formatEtaHuman(lo)}–${formatEtaHuman(hi)}] · $${s.estCostUsd.toFixed(2)}${RESET}`;
  }

  const barWidth = Math.max(10, Math.min(28, innerWidth - visibleLen(etaRight) - 3));
  const indent = interactive ? '  ' : '';
  const row2 = `${indent}${splitRow(renderSmoothBar(s.progressPct, barWidth, s.status), etaRight, innerWidth)}`;

  const stageLabel = s.status === 'done' ? 'done' : s.etaStatus;
  const phaseTag = `${statusBadgeColor(s.etaStatus)}${stageLabel}${RESET}`;
  const modelPlain = truncatePlain(s.model, Math.min(22, Math.floor(innerWidth * 0.42)));
  const maxTask = Math.max(10, innerWidth - modelPlain.length - stageLabel.length - 6);
  const reasonText = s.etaReason || s.currentTask;
  const row3Left = `${phaseTag} ${FG_MUTED}· ${truncatePlain(reasonText, maxTask)}${RESET}`;
  const row3Right = `${FG_MUTED}${modelPlain}${RESET}`;
  const row3 = `${indent}${splitRow(row3Left, row3Right, innerWidth)}`;

  return [row1, row2, row3];
}

function renderSessionInspector(s: ActiveSessionView, colWidth: number): string[] {
  const lines: string[] = [];
  const totalPhaseMs = Math.max(
    1,
    s.phaseDurations.thinking +
      s.phaseDurations.reading +
      s.phaseDurations.coding +
      s.phaseDurations.commands
  );
  const pctOf = (ms: number) => Math.round((ms / totalPhaseMs) * 100);

  lines.push(
    `  ${FG_ICE_BRIGHT}${BOLD}INSPECTING:${RESET} ${FG_WHITE}${truncatePlain(`${s.toolDisplayName} · ${s.chatName}`, colWidth - 16)}${RESET}`
  );
  lines.push(
    `  ${FG_MUTED}Repo:${RESET} ${FG_SECONDARY}${truncatePlain(s.repoName, 22)}${RESET}  ${FG_MUTED}Model:${RESET} ${FG_SECONDARY}${truncatePlain(s.model, 24)}${RESET}`
  );
  lines.push(
    `  ${FG_MUTED}Remaining:${RESET} ${FG_WHITE}${s.remainingTokens.toLocaleString()} tok${RESET} ${FG_MUTED}·${RESET} ${FG_WHITE}${s.remainingSteps} steps${RESET}  ${FG_MUTED}Speed:${RESET} ${FG_ICE_CORE}${s.liveTokPerS.toFixed(1)} tok/s${RESET} ${FG_MUTED}· ${s.liveToolS.toFixed(1)}s/tool${RESET}`
  );
  lines.push(
    `  ${FG_MUTED}Phases:${RESET} ${FG_SECONDARY}Think ${pctOf(s.phaseDurations.thinking)}% · Read ${pctOf(s.phaseDurations.reading)}% · Code ${pctOf(s.phaseDurations.coding)}% · Cmd ${pctOf(s.phaseDurations.commands)}%${RESET}`
  );
  lines.push(
    `  ${FG_MUTED}Engine:${RESET} ${FG_ICE_BRIGHT}${formatModelDisplayName(s.etaMode)}${RESET}  ${FG_MUTED}Elapsed:${RESET} ${FG_SECONDARY}${formatDurationShort(s.elapsedMs)}${RESET}  ${FG_MUTED}Tools:${RESET} ${FG_SECONDARY}${s.toolCalls}${RESET}`
  );
  if (s.speedNote) {
    lines.push(`  ${FG_AMBER}Note:${RESET} ${FG_SECONDARY}${truncatePlain(s.speedNote, colWidth - 10)}${RESET}`);
  }
  return lines;
}

function buildRightSummaryLines(
  snapshot: DashboardSnapshot,
  rightWidth: number,
  uiState?: TuiViewState
): string[] {
  const lines: string[] = [];

  if (snapshot.activeCount >= 2 && snapshot.allDoneByIso) {
    lines.push(
      `${FG_MUTED}ALL DONE BY${RESET}   ${FG_ICE_BRIGHT}${BOLD}${formatWallClock(snapshot.allDoneByIso)}${RESET}`
    );
  } else if (snapshot.sessions.length === 1 && snapshot.sessions[0].finishAtIso) {
    lines.push(
      `${FG_MUTED}DONE AROUND${RESET}   ${FG_ICE_BRIGHT}${BOLD}${formatWallClock(snapshot.sessions[0].finishAtIso)}${RESET}`
    );
  } else {
    lines.push(`${FG_MUTED}STATUS${RESET}        ${FG_SECONDARY}Watching local logs${RESET}`);
  }

  const waitingPart =
    snapshot.waitingCount > 0
      ? `  ${FG_MUTED}·${RESET}  ${FG_AMBER}${snapshot.waitingCount} waiting${RESET}`
      : '';
  lines.push(
    `${FG_WHITE}${BOLD}${snapshot.activeCount}${RESET} ${FG_SECONDARY}running${RESET}${waitingPart}`
  );

  const accVal =
    snapshot.accuracy7d.accuracyPct !== null
      ? `${FG_EMERALD}${BOLD}${snapshot.accuracy7d.accuracyPct}%${RESET} ${FG_MUTED}7d ETA accuracy${RESET}`
      : `${FG_MUTED}Calibrating 7d accuracy${RESET}`;
  lines.push(accVal);

  const xpLine = `${FG_ICE_CORE}Lv.${snapshot.xp.level}${RESET} ${FG_SECONDARY}${truncatePlain(snapshot.xp.levelTitle, Math.max(10, rightWidth - 18))}${RESET} ${FG_MUTED}· ${snapshot.xp.totalHours}h${RESET}`;
  lines.push(xpLine);

  if (uiState) {
    const engineLabel = formatModelDisplayName(uiState.activeEtaMode);
    lines.push(
      `${FG_MUTED}ENGINE${RESET}        ${FG_ICE_BRIGHT}${truncatePlain(engineLabel, Math.max(12, rightWidth - 14))}${RESET}`
    );
  }

  return lines;
}

function renderHistoryLeftRows(
  runs: CompletedRunRecord[],
  selectedIdx: number,
  colWidth: number
): string[] {
  const rows: string[] = [''];
  if (runs.length === 0) {
    rows.push(`${FG_WHITE}${BOLD}No completed runs recorded yet.${RESET}`);
    rows.push('');
    rows.push(
      `${FG_SECONDARY}${truncatePlain('Run a coding session or try --demo to populate local history.', colWidth)}${RESET}`
    );
    return rows;
  }

  const maxVisible = 9;
  const clampedIdx = Math.max(0, Math.min(selectedIdx, runs.length - 1));
  const start = Math.max(0, Math.min(clampedIdx - Math.floor(maxVisible / 2), runs.length - maxVisible));
  const slice = runs.slice(start, start + maxVisible);

  rows.push(
    splitRow(
      `${FG_MUTED}  RECENT COMPLETED SESSIONS (${runs.length})${RESET}`,
      `${FG_MUTED}DURATION · ACCURACY${RESET}`,
      colWidth
    )
  );
  rows.push('');

  slice.forEach((run, i) => {
    const actualIdx = start + i;
    const selected = actualIdx === clampedIdx;
    const prefix = selected ? `${FG_ICE_BRIGHT}${BOLD}▸ ${RESET}` : '  ';
    const acc =
      run.accuracyScore !== null
        ? run.withinRange
          ? `${FG_EMERALD}✓ ${run.accuracyScore}%${RESET}`
          : `${FG_AMBER}${run.accuracyScore}%${RESET}`
        : `${FG_MUTED}—${RESET}`;
    const right = `${FG_WHITE}${formatDurationShort(run.activeDurationMs)}${RESET} ${FG_MUTED}·${RESET} ${acc}`;
    const maxLeft = Math.max(14, colWidth - visibleLen(right) - 4);
    const title = truncatePlain(`${run.tool} · ${run.chatName}`, maxLeft);
    const left = `${prefix}${selected ? `${BOLD}${FG_ICE_BRIGHT}` : FG_SECONDARY}${title}${RESET}`;
    rows.push(splitRow(left, right, colWidth));
  });

  return rows;
}

function renderHistoryRightLines(
  runs: CompletedRunRecord[],
  selectedIdx: number,
  snapshot: DashboardSnapshot,
  rightWidth: number
): string[] {
  const run = runs[Math.max(0, Math.min(selectedIdx, runs.length - 1))];
  const lines: string[] = [];
  if (!run) {
    return buildRightSummaryLines(snapshot, rightWidth);
  }

  const totalPhaseMs = Math.max(
    1,
    run.phaseDurations.thinking +
      run.phaseDurations.reading +
      run.phaseDurations.coding +
      run.phaseDurations.commands
  );
  const pct = (ms: number) => Math.round((ms / totalPhaseMs) * 100);

  lines.push(`${FG_ICE_BRIGHT}${BOLD}RUN DETAILS${RESET}`);
  lines.push(`${FG_WHITE}${truncatePlain(run.chatName, rightWidth)}${RESET}`);
  lines.push(`${FG_MUTED}${truncatePlain(`${run.tool} · ${run.model}`, rightWidth)}${RESET}`);
  lines.push(
    `${FG_MUTED}Repo:${RESET} ${FG_SECONDARY}${truncatePlain(run.repoName, rightWidth - 6)}${RESET}`
  );
  lines.push(
    `${FG_MUTED}Size:${RESET} ${FG_SECONDARY}${run.taskSize}${RESET}  ${FG_MUTED}Tools:${RESET} ${FG_WHITE}${run.toolCalls}${RESET}`
  );
  lines.push(
    `${FG_MUTED}Think ${pct(run.phaseDurations.thinking)}% · Read ${pct(run.phaseDurations.reading)}%${RESET}`
  );
  lines.push(
    `${FG_MUTED}Code ${pct(run.phaseDurations.coding)}% · Cmd ${pct(run.phaseDurations.commands)}%${RESET}`
  );
  return lines;
}

function renderModelsLeftRows(uiState: TuiViewState, colWidth: number): string[] {
  const rows: string[] = [''];
  rows.push(
    splitRow(
      `${FG_WHITE}${BOLD}lynxhorizon-1 Models (pick 1 of 3, or all 3)${RESET}`,
      `${FG_MUTED}Enter / D to download or use${RESET}`,
      colWidth
    )
  );
  rows.push('');

  const allInstalled = uiState.models.every((m) => m.installed);

  const items: Array<{
    id: ActiveModelSetting | 'all';
    title: string;
    badge: string;
    subtitle: string;
    metrics: string;
  }> = [
    ...uiState.models.map((m) => {
      const badge =
        m.active && m.installed
          ? `${FG_EMERALD}${BOLD}● ACTIVE${RESET}`
          : m.installed
            ? `${FG_ICE_BRIGHT}✓ INSTALLED${RESET}`
            : m.recommended
              ? `${FG_AMBER}★ RECOMMENDED${RESET}`
              : `${FG_MUTED}○ OPTIONAL${RESET}`;
      return {
        id: m.id as ActiveModelSetting,
        title: m.recommended ? `${m.displayName} (Recommended)` : m.displayName,
        badge,
        subtitle: `${m.downloadSize} · ${m.hardware}`,
        metrics: `Med ${m.medianErrorSec}s · ETA MAE ${m.etaMaeSec}s · Tok ${Math.round(m.tokenMae)} · Step ${m.stepMae} · ${Math.round(m.latencyMs)}ms`,
      };
    }),
    {
      id: 'all',
      title: 'Install all three (lite + flash + pro)',
      badge: allInstalled
        ? `${FG_EMERALD}✓ ALL INSTALLED${RESET}`
        : `${FG_ICE_BRIGHT}↓ ~4.0 GB TOTAL${RESET}`,
      subtitle: 'Downloads lite, flash, and pro together; sets lite as active default.',
      metrics: 'Hot-swap between all 3 tiers anytime without re-downloading',
    },
  ];

  const clampedIdx = Math.max(0, Math.min(uiState.selectedModelIdx, items.length - 1));
  items.forEach((item, idx) => {
    const selected = idx === clampedIdx;
    const prefix = selected ? `${FG_ICE_BRIGHT}${BOLD}▸ ${RESET}` : '  ';
    const titleColor = selected ? `${BOLD}${FG_ICE_BRIGHT}` : `${BOLD}${FG_WHITE}`;
    rows.push(
      splitRow(
        `${prefix}${titleColor}${truncatePlain(item.title, Math.max(16, colWidth - 18))}${RESET}`,
        item.badge,
        colWidth
      )
    );
    rows.push(`  ${FG_SECONDARY}${truncatePlain(item.subtitle, colWidth - 2)}${RESET}`);
    rows.push(`  ${FG_MUTED}${truncatePlain(item.metrics, colWidth - 2)}${RESET}`);
    rows.push('');
  });

  if (uiState.statusBanner) {
    const color = uiState.modelBusy ? FG_AMBER : FG_ICE_BRIGHT;
    for (const line of wrapPlain(uiState.statusBanner, colWidth - 2)) {
      rows.push(`  ${color}${line}${RESET}`);
    }
  }

  return rows;
}

function renderModelsRightLines(uiState: TuiViewState, rightWidth: number): string[] {
  const lines: string[] = [];
  const idx = uiState.selectedModelIdx;
  const selected = uiState.models[idx];

  if (!selected) {
    lines.push(`${FG_ICE_BRIGHT}${BOLD}INSTALL ALL THREE MODELS${RESET}`);
    lines.push(`${FG_MUTED}lite + flash + pro (~4.0 GB total)${RESET}`);
    lines.push('');
    for (const l of wrapPlain(
      'Downloads all three lynxhorizon-1 tiers (CPU lite + GPU flash 0.4B + GPU pro 1.5B) so you can hot-swap between them anytime.',
      rightWidth
    )) {
      lines.push(`${FG_SECONDARY}${l}${RESET}`);
    }
    lines.push('');
    lines.push(`${FG_MUTED}Default active:${RESET} ${FG_EMERALD}lynxhorizon-1 lite${RESET}`);
    lines.push(`${FG_MUTED}CLI:${RESET} ${FG_ICE_CORE}lynxpace models install all${RESET}`);
    lines.push('');
    lines.push(`${FG_MUTED}Press Enter or D to download all 3.${RESET}`);
    return lines;
  }

  lines.push(`${FG_ICE_BRIGHT}${BOLD}${selected.displayName.toUpperCase()}${RESET}`);
  lines.push(`${FG_MUTED}${truncatePlain(selected.architecture, rightWidth)}${RESET}`);
  lines.push('');
  lines.push(`${FG_MUTED}5,104-example held-out split:${RESET}`);
  lines.push(
    `${FG_MUTED}  ETA Median / MAE:${RESET} ${FG_WHITE}${BOLD}${selected.medianErrorSec}s${RESET} ${FG_MUTED}/${RESET} ${FG_SECONDARY}${selected.etaMaeSec}s${RESET}`
  );
  lines.push(
    `${FG_MUTED}  Token / Step MAE:${RESET} ${FG_SECONDARY}${selected.tokenMae.toFixed(1)} / ${selected.stepMae}${RESET}`
  );
  lines.push(
    `${FG_MUTED}  Speed / Compute:${RESET} ${FG_SECONDARY}${selected.latencyMs}ms (${selected.latencyDevice}) · ${selected.flopsPerQuery}${RESET}`
  );
  lines.push(
    `${FG_MUTED}  Download only:${RESET} ${FG_ICE_BRIGHT}${truncatePlain(selected.downloadSize, rightWidth - 16)}${RESET}`
  );
  lines.push('');
  for (const l of wrapPlain(selected.tradeoffNote, rightWidth)) {
    lines.push(`${selected.recommended ? FG_EMERALD : FG_AMBER}${l}${RESET}`);
  }
  lines.push('');
  lines.push(
    `${FG_MUTED}Baselines:${RESET} ${FG_SECONDARY}Stats 24.8s med · Median 27.3s${RESET}`
  );
  lines.push(
    `${FG_MUTED}100-row slice:${RESET} ${FG_SECONDARY}Lite 97.4s ≈ Frontier 94–100s${RESET}`
  );
  lines.push('');
  const srcLabel = selected.bundledInRepo
    ? AGENT_ETA_REPO_WEB.replace('https://', '')
    : `hf.co/${DEFAULT_HF_REPO}`;
  lines.push(`${FG_MUTED}Source:${RESET}`);
  lines.push(`  ${FG_ICE_CORE}${truncatePlain(srcLabel, rightWidth - 2)}${RESET}`);
  return lines;
}

function renderTabStrip(activeTab: TuiTab): string {
  const tab = (id: TuiTab, label: string) =>
    activeTab === id
      ? `${BOLD}${FG_ICE_BRIGHT}${label}${RESET}`
      : `${FG_MUTED}${label}${RESET}`;
  return `${tab('live', '[1] Live')}  ${tab('history', '[2] History')}  ${tab('models', '[3] Models')}`;
}

export function renderHudFrame(
  snapshot: DashboardSnapshot,
  cols: number = 110,
  dashboardUrl: string = 'http://localhost:4310',
  rows: number = 28,
  uiState?: TuiViewState
): string {
  const width = Math.max(58, cols);
  const padX = width >= 88 ? 4 : 2;
  const contentWidth = width - padX * 2;
  const targetRows = Math.max(12, rows);
  const padCells: StyledCell[] = Array.from({ length: padX }, () => ({ ch: ' ', ansi: '' }));
  const activeTab: TuiTab = uiState?.activeTab ?? 'live';

  const frameCellRows: StyledCell[][] = [];

  const pushPlainRow = (inner: string): void => {
    const innerCells = parseStyledCells(padRightVisible(inner, contentWidth), contentWidth);
    frameCellRows.push([...padCells, ...innerCells, ...padCells]);
  };

  // 1. Borderless top bar
  const modeTag =
    snapshot.mode === 'demo'
      ? `${FG_ICE_BRIGHT}DEMO${RESET}`
      : `${FG_EMERALD}● LIVE${RESET}`;

  let heroRight: string;
  if (snapshot.activeCount >= 2 && snapshot.allDoneByIso) {
    heroRight = `${FG_ICE_BRIGHT}${BOLD}ALL DONE BY ${formatWallClock(snapshot.allDoneByIso)}${RESET}  ${FG_MUTED}·  ${snapshot.activeCount} running${RESET}`;
  } else if (snapshot.sessions.length === 1 && snapshot.sessions[0].finishAtIso) {
    heroRight = `${FG_WHITE}Done around ${BOLD}${FG_ICE_BRIGHT}${formatWallClock(snapshot.sessions[0].finishAtIso)}${RESET}`;
  } else {
    heroRight = `${FG_MUTED}${truncatePlain(dashboardUrl, 32)}${RESET}`;
  }

  const tabPart = uiState && contentWidth >= 74 ? `   ${renderTabStrip(activeTab)}` : '';
  const heroLeft = `${FG_ICE_CORE}${BOLD}◆${RESET} ${BOLD}${FG_WHITE}LYNX${FG_ICE_BRIGHT}PACE${RESET}  ${modeTag}${tabPart}`;
  const hairline = `${FG_HAIRLINE}${'─'.repeat(contentWidth)}${RESET}`;

  pushPlainRow('');
  pushPlainRow(splitRow(heroLeft, heroRight, contentWidth));
  if (uiState && contentWidth < 74) {
    pushPlainRow(renderTabStrip(activeTab));
  }
  pushPlainRow(hairline);

  const chromeRows = uiState && contentWidth < 74 ? 6 : 5;
  const bodyHeight = Math.max(6, targetRows - chromeRows);
  const useSplit = width >= 84;

  const buildLiveLeftRows = (colWidth: number): string[] => {
    const leftRows: string[] = [];
    if (snapshot.sessions.length === 0) {
      leftRows.push('');
      leftRows.push('');
      leftRows.push(`${FG_WHITE}${BOLD}Watching local AI coding sessions…${RESET}`);
      leftRows.push('');
      leftRows.push(
        `${FG_SECONDARY}${truncatePlain('Start a prompt in Antigravity, Codex, Claude Code, Gemini CLI, or Cursor.', colWidth)}${RESET}`
      );
      leftRows.push('');
      leftRows.push(`${FG_MUTED}Preview: ${FG_ICE_BRIGHT}lynxpace --demo${RESET}`);
      const activeInstalled =
        uiState?.models.find((m) => m.active && m.installed) ??
        uiState?.models.find((m) => m.installed);
      if (activeInstalled) {
        leftRows.push(
          `${FG_MUTED}Model:   ${FG_EMERALD}✓ ${activeInstalled.displayName} active${RESET} ${FG_MUTED}· Press 3 to switch${RESET}`
        );
      } else {
        leftRows.push(
          `${FG_MUTED}Models:  ${FG_ICE_BRIGHT}Press 3 to install lynxhorizon-1 lite (recommended)${RESET}`
        );
      }
      return leftRows;
    }

    const interactive = Boolean(uiState);
    const clampedSel = Math.max(
      0,
      Math.min(uiState?.selectedSessionIdx ?? 0, snapshot.sessions.length - 1)
    );
    const heroSession = snapshot.sessions[clampedSel];
    const others = snapshot.sessions
      .map((session, globalIdx) => ({ session, globalIdx }))
      .filter(({ globalIdx }) => globalIdx !== clampedSel);

    leftRows.push('');
    // Big unmistakable spotlight card for the active/selected session
    for (const row of renderHeroSessionCard(heroSession, colWidth)) {
      leftRows.push(row);
    }
    if (interactive && uiState?.inspectSession) {
      leftRows.push('');
      for (const detailRow of renderSessionInspector(heroSession, colWidth)) {
        leftRows.push(detailRow);
      }
    }

    // Compact rows for any other concurrent sessions
    const maxOthers = uiState?.inspectSession ? 1 : 2;
    const visibleOthers = others.slice(0, maxOthers);
    if (visibleOthers.length > 0) {
      leftRows.push('');
      leftRows.push(`${FG_HAIRLINE}${'─'.repeat(colWidth)}${RESET}`);
      visibleOthers.forEach(({ session }, idx) => {
        for (const row of renderCompactSession(session, colWidth, false, interactive)) {
          leftRows.push(row);
        }
        if (idx < visibleOthers.length - 1) {
          leftRows.push('');
        }
      });
    }
    const shownCount = 1 + visibleOthers.length;
    if (snapshot.sessions.length > shownCount) {
      leftRows.push('');
      leftRows.push(
        `${FG_MUTED}Showing ${shownCount} of ${snapshot.sessions.length} · ↑/↓ to switch spotlight${RESET}`
      );
    }
    return leftRows;
  };

  if (useSplit) {
    const gutter = 5;
    const rightWidth = Math.max(36, Math.min(40, Math.floor(contentWidth * 0.38)));
    const leftWidth = contentWidth - rightWidth - gutter;
    const gutterCells: StyledCell[] = Array.from({ length: gutter }, () => ({ ch: ' ', ansi: '' }));

    let leftRows: string[];
    let rightLines: string[];
    let showLynxBackdrop = true;

    if (activeTab === 'history') {
      leftRows = renderHistoryLeftRows(
        snapshot.recentRuns,
        uiState?.selectedHistoryIdx ?? 0,
        leftWidth
      );
      rightLines = renderHistoryRightLines(
        snapshot.recentRuns,
        uiState?.selectedHistoryIdx ?? 0,
        snapshot,
        rightWidth
      );
    } else if (activeTab === 'models' && uiState) {
      leftRows = renderModelsLeftRows(uiState, leftWidth);
      rightLines = renderModelsRightLines(uiState, rightWidth);
      showLynxBackdrop = false;
    } else {
      leftRows = buildLiveLeftRows(leftWidth);
      rightLines = buildRightSummaryLines(snapshot, rightWidth, uiState);
    }

    const lynxTop = Math.max(0, Math.min(1, bodyHeight - LYNX_BACKDROP_CHARS.length));
    const summaryTop = showLynxBackdrop
      ? Math.max(0, bodyHeight - rightLines.length - 1)
      : Math.min(1, Math.max(0, bodyHeight - rightLines.length));

    for (let r = 0; r < bodyHeight; r++) {
      const leftText = leftRows[r] ?? '';
      const leftCells = parseStyledCells(padRightVisible(leftText, leftWidth), leftWidth);

      const wmIdx = r - lynxTop;
      const wmChars =
        showLynxBackdrop && wmIdx >= 0 && wmIdx < LYNX_BACKDROP_CHARS.length
          ? LYNX_BACKDROP_CHARS[wmIdx]
          : null;
      const wmTones =
        showLynxBackdrop && wmIdx >= 0 && wmIdx < LYNX_BACKDROP_TONES.length
          ? LYNX_BACKDROP_TONES[wmIdx]
          : null;
      const wmBodyAnsi = lynxBodyAnsi(Math.max(0, wmIdx), LYNX_BACKDROP_CHARS.length);

      const sumIdx = r - summaryTop;
      const rightText = sumIdx >= 0 && sumIdx < rightLines.length ? rightLines[sumIdx] : '';
      const rightCells = compositeZoneCells(rightText, rightWidth, wmChars, wmTones, wmBodyAnsi);

      frameCellRows.push([...padCells, ...leftCells, ...gutterCells, ...rightCells, ...padCells]);
    }
  } else {
    let bodyRows: string[];
    if (activeTab === 'history') {
      bodyRows = renderHistoryLeftRows(
        snapshot.recentRuns,
        uiState?.selectedHistoryIdx ?? 0,
        contentWidth
      );
    } else if (activeTab === 'models' && uiState) {
      bodyRows = renderModelsLeftRows(uiState, contentWidth);
    } else {
      bodyRows = buildLiveLeftRows(contentWidth);
    }

    const clippedBody = bodyRows.slice(0, bodyHeight);
    while (clippedBody.length < bodyHeight) clippedBody.push('');
    const wmStart = Math.max(0, Math.floor((clippedBody.length - LYNX_BACKDROP_CHARS.length) / 2));

    clippedBody.forEach((rowContent, idx) => {
      const showWm = activeTab === 'live';
      const wmIdx = idx - wmStart;
      const wmChars =
        showWm && wmIdx >= 0 && wmIdx < LYNX_BACKDROP_CHARS.length
          ? LYNX_BACKDROP_CHARS[wmIdx]
          : null;
      const wmTones =
        showWm && wmIdx >= 0 && wmIdx < LYNX_BACKDROP_TONES.length
          ? LYNX_BACKDROP_TONES[wmIdx]
          : null;
      const wmBodyAnsi = lynxBodyAnsi(Math.max(0, wmIdx), LYNX_BACKDROP_CHARS.length);
      const innerCells = compositeZoneCells(rowContent, contentWidth, wmChars, wmTones, wmBodyAnsi);
      frameCellRows.push([...padCells, ...innerCells, ...padCells]);
    });
  }

  // 3. Borderless pinned bottom status bar
  pushPlainRow(hairline);
  const muteText = snapshot.muted ? 'M Unmute' : 'M Mute';
  let footLeft: string;
  if (!uiState) {
    footLeft = `${FG_MUTED}[${muteText}]   [Q Quit]${RESET}`;
  } else if (activeTab === 'models') {
    footLeft = `${FG_MUTED}[↑↓ Pick] [Enter/D Install/Use] [Tab View] [O Web] [Q Quit]${RESET}`;
  } else if (activeTab === 'history') {
    footLeft = `${FG_MUTED}[↑↓ Pick] [Tab View] [O Web] [${muteText}] [Q Quit]${RESET}`;
  } else {
    footLeft = `${FG_MUTED}[↑↓ Select] [Enter Inspect] [Tab View] [O Web] [${muteText}] [Q Quit]${RESET}`;
  }
  const footRight = `${FG_MUTED}${truncatePlain(dashboardUrl, Math.max(14, contentWidth - visibleLen(footLeft) - 2))}${RESET}`;
  pushPlainRow(splitRow(footLeft, footRight, contentWidth));

  const totalRows = frameCellRows.length;
  return frameCellRows
    .map((cells, idx) => renderCellsWithBg(cells, rowBgAnsi(idx, totalRows)))
    .join('\n');
}
