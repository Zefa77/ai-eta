import type { ActiveSessionView, DashboardSnapshot } from '../types.js';
import { LYNX_BACKDROP_CHARS, LYNX_BACKDROP_TONES } from './lynxBackdrop.js';

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';

// Snow Country palette (inspired by #D6DADF -> #C7CDD4 -> #99A2AC -> #596068 -> #252A32)
const FG_WHITE = '\x1b[38;2;246;248;251m';
const FG_SECONDARY = '\x1b[38;2;214;218;223m'; // #D6DADF
const FG_MUTED = '\x1b[38;2;153;162;172m';     // #99A2AC
const FG_HAIRLINE = '\x1b[38;2;118;126;136m';
const FG_ICE_BRIGHT = '\x1b[38;2;165;230;255m';
const FG_ICE_CORE = '\x1b[38;2;96;205;252m';
const FG_ROSE = '\x1b[38;2;251;113;133m';
const FG_ROSE_SOFT = '\x1b[38;2;253;164;175m';
const FG_AMBER = '\x1b[38;2;251;191;36m';
const FG_EMERALD = '\x1b[38;2;74;222;128m';
const FG_TRACK = '\x1b[38;2;89;96;104m';       // #596068

// Smooth vertical background gradient stops: Snow Country misty slate (#596068) -> deep obsidian (#252A32 -> #181C22)
const BG_GRADIENT_STOPS: ReadonlyArray<[number, number, number]> = [
  [89, 96, 104],   // 0%   #596068
  [68, 74, 82],    // 25%  mid mist-slate
  [50, 56, 65],    // 50%  cool slate
  [37, 42, 50],    // 75%  #252A32
  [24, 28, 34],    // 100% deep winter obsidian
];

// Frosted Snow Country Lynx watermark gradient stops (#D6DADF -> #C7CDD4 -> #99A2AC -> #596068)
const LYNX_GRADIENT_STOPS: ReadonlyArray<[number, number, number]> = [
  [184, 191, 200], // top ears (softened #C7CDD4)
  [153, 162, 172], // head/visor (#99A2AC)
  [120, 128, 138], // torso
  [92, 100, 110],  // paws (#596068)
];

const FG_WATERMARK_GLOW = '\x1b[38;2;214;218;223m'; // #D6DADF frosted glint on eyes & >> chevrons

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
  if (maxLen <= 1) return '';
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(1, maxLen - 1))}…`;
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

  // Snapshot original foreground occupancy BEFORE painting watermark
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

function renderCompactSession(s: ActiveSessionView, colWidth: number): string[] {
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
  const maxTitleLeft = Math.max(16, colWidth - visibleLen(pctRight) - 3);
  const titlePlain = `${s.toolDisplayName} · ${s.chatName}`;
  const leftTitle =
    titlePlain.length <= maxTitleLeft
      ? `${BOLD}${FG_WHITE}${s.toolDisplayName}${RESET} ${FG_MUTED}·${RESET} ${FG_SECONDARY}${s.chatName}${RESET}`
      : `${BOLD}${FG_WHITE}${s.toolDisplayName}${RESET} ${FG_MUTED}·${RESET} ${FG_SECONDARY}${truncatePlain(s.chatName, Math.max(8, maxTitleLeft - s.toolDisplayName.length - 3))}${RESET}`;

  const row1 = splitRow(leftTitle, pctRight, colWidth);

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
    etaRight = `${FG_WHITE}${s.etaSeconds}s${RESET}${deltaTag} ${FG_MUTED}[${lo}–${hi}s] · $${s.estCostUsd.toFixed(2)}${RESET}`;
  }

  const barWidth = Math.max(12, Math.min(28, colWidth - visibleLen(etaRight) - 3));
  const row2 = splitRow(renderSmoothBar(s.progressPct, barWidth, s.status), etaRight, colWidth);

  const stageLabel = s.status === 'done' ? 'done' : s.etaStatus;
  const phaseTag = `${FG_ICE_CORE}${stageLabel}${RESET}`;
  const modelPlain = truncatePlain(s.model, Math.min(22, Math.floor(colWidth * 0.42)));
  const maxTask = Math.max(10, colWidth - modelPlain.length - stageLabel.length - 6);
  const reasonText = s.etaReason || s.currentTask;
  const row3Left = `${phaseTag} ${FG_MUTED}· ${truncatePlain(reasonText, maxTask)}${RESET}`;
  const row3Right = `${FG_MUTED}${modelPlain}${RESET}`;
  const row3 = splitRow(row3Left, row3Right, colWidth);

  return [row1, row2, row3];
}

function buildRightSummaryLines(snapshot: DashboardSnapshot, rightWidth: number): string[] {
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

  return lines;
}

export function renderHudFrame(
  snapshot: DashboardSnapshot,
  cols: number = 110,
  dashboardUrl: string = 'http://localhost:4310',
  rows: number = 28
): string {
  const width = Math.max(58, cols);
  const padX = width >= 88 ? 4 : 2;
  const contentWidth = width - padX * 2;
  const targetRows = Math.max(24, rows - 1);
  const padCells: StyledCell[] = Array.from({ length: padX }, () => ({ ch: ' ', ansi: '' }));

  // Build every frame row as StyledCell[] first, then paint the smooth vertical Snow Country background gradient across all rows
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

  const heroLeft = `${FG_ICE_CORE}${BOLD}◆${RESET} ${BOLD}${FG_WHITE}LYNX${FG_ICE_BRIGHT}PACE${RESET}   ${modeTag}`;
  const hairline = `${FG_HAIRLINE}${'─'.repeat(contentWidth)}${RESET}`;

  pushPlainRow('');
  pushPlainRow(splitRow(heroLeft, heroRight, contentWidth));
  pushPlainRow(hairline);

  const chromeRows = 5;
  const minBodyRows = Math.max(LYNX_BACKDROP_CHARS.length + 4, targetRows - chromeRows);

  // 2. Asymmetric Cockpit split on standard/wide terminals (>= 84 cols)
  const useSplit = width >= 84;

  if (useSplit) {
    const gutter = 5;
    const rightWidth = Math.max(36, Math.min(40, Math.floor(contentWidth * 0.38)));
    const leftWidth = contentWidth - rightWidth - gutter;
    const gutterCells: StyledCell[] = Array.from({ length: gutter }, () => ({ ch: ' ', ansi: '' }));

    const leftRows: string[] = [];
    if (snapshot.sessions.length === 0) {
      leftRows.push('');
      leftRows.push('');
      leftRows.push(`${FG_WHITE}${BOLD}Watching local AI coding sessions…${RESET}`);
      leftRows.push('');
      leftRows.push(
        `${FG_SECONDARY}${truncatePlain('Start a prompt in Antigravity, Codex, Claude Code, Gemini CLI, or Cursor.', leftWidth)}${RESET}`
      );
      leftRows.push('');
      leftRows.push(
        `${FG_MUTED}Preview: ${FG_ICE_BRIGHT}npx github:Zefa77/lynxpace --demo${RESET}`
      );
    } else {
      const visible = snapshot.sessions.slice(0, 4);
      const gapRows = visible.length <= 3 ? 2 : 1;
      leftRows.push('');
      visible.forEach((session, idx) => {
        for (const row of renderCompactSession(session, leftWidth)) {
          leftRows.push(row);
        }
        if (idx < visible.length - 1) {
          for (let g = 0; g < gapRows; g++) leftRows.push('');
        }
      });
      if (snapshot.sessions.length > visible.length) {
        leftRows.push('');
        leftRows.push(
          `${FG_MUTED}+${snapshot.sessions.length - visible.length} more active — open ${dashboardUrl}${RESET}`
        );
      }
    }

    const summaryLines = buildRightSummaryLines(snapshot, rightWidth);
    const bodyHeight = Math.max(
      minBodyRows,
      leftRows.length + 1,
      LYNX_BACKDROP_CHARS.length + summaryLines.length + 2
    );

    const lynxTop = 1;
    const summaryTop = Math.max(
      lynxTop + LYNX_BACKDROP_CHARS.length + 1,
      bodyHeight - summaryLines.length - 1
    );

    for (let r = 0; r < bodyHeight; r++) {
      const leftText = leftRows[r] ?? '';
      const leftCells = parseStyledCells(padRightVisible(leftText, leftWidth), leftWidth);

      const wmIdx = r - lynxTop;
      const wmChars =
        wmIdx >= 0 && wmIdx < LYNX_BACKDROP_CHARS.length ? LYNX_BACKDROP_CHARS[wmIdx] : null;
      const wmTones =
        wmIdx >= 0 && wmIdx < LYNX_BACKDROP_TONES.length ? LYNX_BACKDROP_TONES[wmIdx] : null;
      const wmBodyAnsi = lynxBodyAnsi(Math.max(0, wmIdx), LYNX_BACKDROP_CHARS.length);

      const sumIdx = r - summaryTop;
      const rightText = sumIdx >= 0 && sumIdx < summaryLines.length ? summaryLines[sumIdx] : '';
      const rightCells = compositeZoneCells(rightText, rightWidth, wmChars, wmTones, wmBodyAnsi);

      frameCellRows.push([...padCells, ...leftCells, ...gutterCells, ...rightCells, ...padCells]);
    }
  } else {
    const bodyRows: string[] = [];
    if (snapshot.sessions.length === 0) {
      bodyRows.push('');
      bodyRows.push(`${FG_WHITE}${BOLD}Watching local AI coding sessions…${RESET}`);
      bodyRows.push(
        `${FG_SECONDARY}${truncatePlain('Start a prompt in any supported coding agent.', contentWidth)}${RESET}`
      );
      bodyRows.push(`${FG_MUTED}Preview: ${FG_ICE_BRIGHT}npx github:Zefa77/lynxpace --demo${RESET}`);
    } else {
      bodyRows.push('');
      snapshot.sessions.slice(0, 4).forEach((session, idx, arr) => {
        for (const row of renderCompactSession(session, contentWidth)) {
          bodyRows.push(row);
        }
        if (idx < arr.length - 1) bodyRows.push('');
      });
    }

    while (bodyRows.length < minBodyRows) bodyRows.push('');
    const wmStart = Math.floor((bodyRows.length - LYNX_BACKDROP_CHARS.length) / 2);

    bodyRows.forEach((rowContent, idx) => {
      const wmIdx = idx - wmStart;
      const wmChars =
        wmIdx >= 0 && wmIdx < LYNX_BACKDROP_CHARS.length ? LYNX_BACKDROP_CHARS[wmIdx] : null;
      const wmTones =
        wmIdx >= 0 && wmIdx < LYNX_BACKDROP_TONES.length ? LYNX_BACKDROP_TONES[wmIdx] : null;
      const wmBodyAnsi = lynxBodyAnsi(Math.max(0, wmIdx), LYNX_BACKDROP_CHARS.length);
      const innerCells = compositeZoneCells(rowContent, contentWidth, wmChars, wmTones, wmBodyAnsi);
      frameCellRows.push([...padCells, ...innerCells, ...padCells]);
    });
  }

  // 3. Borderless pinned bottom status bar
  pushPlainRow(hairline);
  const muteText = snapshot.muted ? 'M Unmute' : 'M Mute';
  const footLeft = `${FG_MUTED}[${muteText}]   [Q Quit]${RESET}`;
  const footRight = `${FG_MUTED}${truncatePlain(dashboardUrl, Math.max(18, contentWidth - visibleLen(footLeft) - 2))}${RESET}`;
  pushPlainRow(splitRow(footLeft, footRight, contentWidth));

  // Paint smooth vertical Snow Country truecolor background gradient across every row
  const totalRows = frameCellRows.length;
  return frameCellRows
    .map((cells, idx) => renderCellsWithBg(cells, rowBgAnsi(idx, totalRows)))
    .join('\n');
}
