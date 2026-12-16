import type { ActiveSessionView, DashboardSnapshot } from '../types.js';
import { LYNX_BACKDROP_CHARS, LYNX_BACKDROP_TONES } from './lynxBackdrop.js';

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';

// Arctic Ice & Midnight Obsidian ANSI palette
const FG_WHITE = '\x1b[38;2;243;247;252m';
const FG_SECONDARY = '\x1b[38;2;152;169;190m';
const FG_MUTED = '\x1b[38;2;100;116;139m';
const FG_HAIRLINE = '\x1b[38;2;26;42;62m';
const FG_ICE_BRIGHT = '\x1b[38;2;125;211;252m';
const FG_ICE_CORE = '\x1b[38;2;56;189;248m';
const FG_ROSE = '\x1b[38;2;244;63;94m';
const FG_ROSE_SOFT = '\x1b[38;2;253;164;175m';
const FG_AMBER = '\x1b[38;2;245;158;11m';
const FG_EMERALD = '\x1b[38;2;52;211;153m';
const FG_TRACK = '\x1b[38;2;24;36;52m';

// Smooth background Braille Lynx watermark colors (subtle, never fights foreground text)
const FG_WATERMARK_BODY = '\x1b[38;2;28;46;68m';
const FG_WATERMARK_GLOW = '\x1b[38;2;76;70;46m';

const ICE_STOPS = [
  '\x1b[38;2;12;74;110m',
  '\x1b[38;2;14;116;166m',
  '\x1b[38;2;14;165;233m',
  '\x1b[38;2;56;189;248m',
  '\x1b[38;2;96;205;252m',
  '\x1b[38;2;125;211;252m',
];

const ROSE_STOPS = [
  '\x1b[38;2;136;19;55m',
  '\x1b[38;2;190;18;60m',
  '\x1b[38;2;225;29;72m',
  '\x1b[38;2;244;63;94m',
  '\x1b[38;2;251;113;133m',
  '\x1b[38;2;253;164;175m',
];

const ANSI_RE = /\x1b\[[0-9;]*m/g;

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

function compositeRowWithBackdrop(
  content: string,
  fullWidth: number,
  padX: number,
  wmChars: string | null,
  wmTones: string | null
): string {
  const innerWidth = fullWidth - padX * 2;
  const paddedContent = ' '.repeat(padX) + content;
  const cells = parseStyledCells(paddedContent, fullWidth);

  if (!wmChars || !wmTones) {
    let out = '';
    let currentAnsi = '';
    for (let col = 0; col < fullWidth; col++) {
      const cell = cells[col];
      if (cell.ansi !== currentAnsi) {
        out += cell.ansi === '' ? RESET : RESET + cell.ansi;
        currentAnsi = cell.ansi;
      }
      out += cell.ch;
    }
    if (currentAnsi !== '') out += RESET;
    return out;
  }

  const wmWidth = wmChars.length;
  const startCol = Math.floor((fullWidth - wmWidth) / 2);

  // Protect foreground text runs + 1-cell breathing margin so watermark never cuts into words
  const isProtected = (col: number): boolean => {
    if (cells[col].ch !== ' ') return true;
    const leftBusy = col > 0 && cells[col - 1].ch !== ' ';
    const rightBusy = col < fullWidth - 1 && cells[col + 1].ch !== ' ';
    return leftBusy || rightBusy;
  };

  let out = '';
  let currentAnsi = '';

  for (let col = 0; col < fullWidth; col++) {
    const cell = cells[col];
    const wmIdx = col - startCol;
    const wmChar = wmIdx >= 0 && wmIdx < wmWidth ? wmChars[wmIdx] : ' ';
    const wmTone = wmIdx >= 0 && wmIdx < wmWidth ? wmTones[wmIdx] : ' ';

    let ch = cell.ch;
    let targetAnsi = cell.ansi;

    if (!isProtected(col) && wmChar !== ' ') {
      ch = wmChar;
      targetAnsi = wmTone === 'e' ? FG_WATERMARK_GLOW : FG_WATERMARK_BODY;
    }

    if (targetAnsi !== currentAnsi) {
      out += targetAnsi === '' ? RESET : RESET + targetAnsi;
      currentAnsi = targetAnsi;
    }
    out += ch;
  }

  if (currentAnsi !== '') {
    out += RESET;
  }
  void innerWidth;
  return out;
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

function renderSessionBlock(s: ActiveSessionView, contentWidth: number): string[] {
  const pct = `${Math.round(s.progressPct)}%`;
  const pctColor =
    s.status === 'done'
      ? FG_EMERALD
      : s.status === 'waiting'
        ? FG_AMBER
        : s.status === 'overrunning'
          ? FG_ROSE
          : FG_ICE_BRIGHT;

  let rightMeta: string;
  if (s.status === 'done') {
    rightMeta = `${FG_EMERALD}${BOLD}✓ Done${RESET} ${FG_MUTED}in ${formatDurationShort(s.elapsedMs)}${RESET}`;
  } else if (s.status === 'waiting') {
    rightMeta = `${FG_AMBER}${BOLD}Waiting for you${RESET}   ${BOLD}${pctColor}${pct}${RESET}`;
  } else if (s.status === 'overrunning') {
    const overM = Math.max(1, Math.round(s.overrunMs / 60_000));
    rightMeta = `${FG_ROSE_SOFT}Overrunning (+${overM}m)${RESET}   ${BOLD}${pctColor}${pct}${RESET}`;
  } else {
    rightMeta = `${FG_WHITE}${formatEtaShort(s.etaMinMs, s.etaMaxMs)}${RESET} ${FG_MUTED}· ${formatWallClock(s.finishAtIso)}${RESET}   ${BOLD}${pctColor}${pct}${RESET}`;
  }

  const maxLeft = Math.max(16, contentWidth - visibleLen(rightMeta) - 4);
  const titlePlain = `${s.toolDisplayName}  ·  ${s.chatName}`;
  const leftTitle =
    titlePlain.length <= maxLeft
      ? `${BOLD}${FG_WHITE}${s.toolDisplayName}${RESET}  ${FG_MUTED}·${RESET}  ${FG_SECONDARY}${s.chatName}${RESET}`
      : `${BOLD}${FG_WHITE}${s.toolDisplayName}${RESET}  ${FG_MUTED}·${RESET}  ${FG_SECONDARY}${truncatePlain(s.chatName, Math.max(8, maxLeft - s.toolDisplayName.length - 5))}${RESET}`;

  const row1 = splitRow(leftTitle, rightMeta, contentWidth);
  const row2 = renderSmoothBar(s.progressPct, contentWidth, s.status);

  const phaseTag = `${FG_ICE_CORE}${s.currentPhase}${RESET}`;
  const modelPlain = truncatePlain(s.model, 28);
  const maxTask = Math.max(12, contentWidth - modelPlain.length - s.currentPhase.length - 8);
  const row3Left = `${phaseTag}  ${FG_MUTED}·  ${truncatePlain(s.currentTask, maxTask)}${RESET}`;
  const row3Right = `${FG_MUTED}${modelPlain}${RESET}`;
  const row3 = splitRow(row3Left, row3Right, contentWidth);

  return [row1, row2, row3];
}

export function renderHudFrame(
  snapshot: DashboardSnapshot,
  cols: number = 104,
  dashboardUrl: string = 'http://localhost:4310',
  rows: number = 28
): string {
  const width = Math.max(58, cols);
  const padX = width >= 88 ? 4 : 2;
  const contentWidth = width - padX * 2;
  const targetRows = Math.max(24, rows - 1);

  const lines: string[] = [];

  // 1. Borderless full-width top header (airy, zero box walls)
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

  lines.push(compositeRowWithBackdrop('', width, padX, null, null));
  lines.push(compositeRowWithBackdrop(splitRow(heroLeft, heroRight, contentWidth), width, padX, null, null));
  lines.push(compositeRowWithBackdrop(hairline, width, padX, null, null));

  // 2. Open full-viewport body with generous breathing room & centered Braille Lynx backdrop
  const bodyRows: string[] = [];
  const chromeRows = 5; // top blank + header + hairline + bottom hairline + footer
  const minBodyRows = Math.max(LYNX_BACKDROP_CHARS.length, targetRows - chromeRows);

  if (snapshot.sessions.length === 0) {
    const emptyBlock = [
      `${FG_WHITE}${BOLD}Watching local AI coding sessions…${RESET}`,
      '',
      `${FG_SECONDARY}Start a prompt in Antigravity, Codex, Claude Code, Gemini CLI, or Cursor.${RESET}`,
      `${FG_MUTED}Or preview right away:  ${FG_ICE_BRIGHT}npx github:Zefa77/lynxpace --demo${RESET}`,
    ];
    const topPad = Math.max(2, Math.floor((minBodyRows - emptyBlock.length) / 2));
    for (let i = 0; i < topPad; i++) bodyRows.push('');
    for (const row of emptyBlock) bodyRows.push(row);
    while (bodyRows.length < minBodyRows) bodyRows.push('');
  } else {
    const visible = snapshot.sessions.slice(0, 4);
    const sessionGap = visible.length <= 3 ? 2 : 1;

    // Top breathing room before first session
    bodyRows.push('');
    bodyRows.push('');

    visible.forEach((session, idx) => {
      for (const line of renderSessionBlock(session, contentWidth)) {
        bodyRows.push(line);
      }
      if (idx < visible.length - 1) {
        for (let g = 0; g < sessionGap; g++) bodyRows.push('');
      }
    });

    if (snapshot.sessions.length > visible.length) {
      bodyRows.push('');
      bodyRows.push(
        `${FG_MUTED}+${snapshot.sessions.length - visible.length} more active — open ${dashboardUrl}${RESET}`
      );
    }

    while (bodyRows.length < minBodyRows) {
      bodyRows.push('');
    }
  }

  const wmStartRow = Math.floor((bodyRows.length - LYNX_BACKDROP_CHARS.length) / 2);

  bodyRows.forEach((rowContent, idx) => {
    const wmIdx = idx - wmStartRow;
    const wmChars =
      wmIdx >= 0 && wmIdx < LYNX_BACKDROP_CHARS.length
        ? LYNX_BACKDROP_CHARS[wmIdx]
        : null;
    const wmTones =
      wmIdx >= 0 && wmIdx < LYNX_BACKDROP_TONES.length
        ? LYNX_BACKDROP_TONES[wmIdx]
        : null;
    lines.push(compositeRowWithBackdrop(rowContent, width, padX, wmChars, wmTones));
  });

  // 3. Borderless pinned bottom status bar
  lines.push(compositeRowWithBackdrop(hairline, width, padX, null, null));
  const muteText = snapshot.muted ? 'M Unmute' : 'M Mute';
  const xpTag =
    snapshot.accuracy7d.accuracyPct !== null
      ? `Lv.${snapshot.xp.level} · ${snapshot.accuracy7d.accuracyPct}% 7d accuracy`
      : `Lv.${snapshot.xp.level}`;
  const footLeft = `${FG_MUTED}[${muteText}]   [Q Quit]   ${FG_SECONDARY}${xpTag}${RESET}`;
  const footRight = `${FG_MUTED}${truncatePlain(dashboardUrl, Math.max(18, contentWidth - visibleLen(footLeft) - 2))}${RESET}`;
  lines.push(compositeRowWithBackdrop(splitRow(footLeft, footRight, contentWidth), width, padX, null, null));

  return lines.join('\n');
}
