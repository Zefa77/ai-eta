import type { ActiveSessionView, DashboardSnapshot } from '../types.js';

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';

// Arctic Ice & Midnight Obsidian ANSI palette
const FG_WHITE = '\x1b[38;2;243;247;252m';
const FG_SECONDARY = '\x1b[38;2;152;169;190m';
const FG_MUTED = '\x1b[38;2;100;116;139m';
const FG_BORDER = '\x1b[38;2;46;78;112m';
const FG_DIVIDER = '\x1b[38;2;28;46;68m';
const FG_ICE_BRIGHT = '\x1b[38;2;125;211;252m';
const FG_ICE_CORE = '\x1b[38;2;56;189;248m';
const FG_ROSE = '\x1b[38;2;244;63;94m';
const FG_ROSE_SOFT = '\x1b[38;2;253;164;175m';
const FG_AMBER = '\x1b[38;2;245;158;11m';
const FG_EMERALD = '\x1b[38;2;52;211;153m';
const FG_TRACK = '\x1b[38;2;26;38;54m';

// Subtle background watermark colors (Foxback-style logo behind telemetry)
const FG_WATERMARK = '\x1b[38;2;24;42;62m';
const FG_WATERMARK_EYE = '\x1b[38;2;38;86;118m';

const BG_HEADER = '\x1b[48;2;10;18;30m';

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

// Centered geometric Lynx mascot silhouette (strictly 1-cell-wide characters)
const LYNX_WATERMARK: string[] = [
  '    /\\                 /\\    ',
  '   /  \\               /  \\   ',
  '  / /\\ \\             / /\\ \\  ',
  ' / /  \\ \\___________/ /  \\ \\ ',
  ' | |   \\_____________/   | | ',
  '  \\ \\   /  ▄▄   ▄▄  \\   / /  ',
  '   \\ \\ /  ▀██▀ ▀██▀  \\ / /   ',
  '    \\ |     \\  v  /     | /  ',
  '   /▀ |      \\───/      | ▀\\ ',
  '  /▀▀  \\    /  │  \\    /  ▀▀\\',
  '     \\__\\  /  / \\  \\  /__/   ',
  '         \\/  /───\\  \\/       ',
  '             \\───/           ',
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

function padRightVisible(text: string, width: number): string {
  const len = visibleLen(text);
  if (len >= width) return text;
  return text + ' '.repeat(width - len);
}

function splitRow(left: string, right: string, innerWidth: number): string {
  const gap = Math.max(1, innerWidth - visibleLen(left) - visibleLen(right));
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

function compositeWatermark(
  content: string,
  innerWidth: number,
  watermarkLine: string | null,
  isEyeRow: boolean
): string {
  if (!watermarkLine) {
    return padRightVisible(content, innerWidth);
  }

  const wmWidth = watermarkLine.length;
  const startCol = Math.floor((innerWidth - wmWidth) / 2);
  const cells = parseStyledCells(content, innerWidth);

  // Protect foreground text runs + 1-cell breathing margin so watermark never breaks words
  const isProtected = (col: number): boolean => {
    if (cells[col].ch !== ' ') return true;
    const leftBusy = col > 0 && cells[col - 1].ch !== ' ';
    const rightBusy = col < innerWidth - 1 && cells[col + 1].ch !== ' ';
    return leftBusy || rightBusy;
  };

  let out = '';
  let currentAnsi = '';

  for (let col = 0; col < innerWidth; col++) {
    const cell = cells[col];
    const wmIdx = col - startCol;
    const wmChar = wmIdx >= 0 && wmIdx < wmWidth ? watermarkLine[wmIdx] : ' ';

    let ch = cell.ch;
    let targetAnsi = cell.ansi;

    if (!isProtected(col) && wmChar !== ' ') {
      ch = wmChar;
      const isEyeGlyph = isEyeRow && (wmChar === '█' || wmChar === '▀' || wmChar === '▄');
      targetAnsi = isEyeGlyph ? FG_WATERMARK_EYE : FG_WATERMARK;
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
  return out;
}

function frameTop(width: number): string {
  return `${FG_BORDER}╭${'─'.repeat(width - 2)}╮${RESET}`;
}

function frameDivider(width: number): string {
  return `${FG_BORDER}├${FG_DIVIDER}${'─'.repeat(width - 2)}${FG_BORDER}┤${RESET}`;
}

function frameRow(
  content: string,
  width: number,
  bg: string = '',
  watermarkLine: string | null = null,
  isEyeRow: boolean = false
): string {
  const inner = width - 4;
  if (bg) {
    const padded = padRightVisible(content, inner);
    return `${FG_BORDER}│${RESET}${bg} ${padded} ${RESET}${FG_BORDER}│${RESET}`;
  }
  const rendered = compositeWatermark(content, inner, watermarkLine, isEyeRow);
  return `${FG_BORDER}│${RESET} ${rendered} ${FG_BORDER}│${RESET}`;
}

function frameBottom(width: number): string {
  return `${FG_BORDER}╰${'─'.repeat(width - 2)}╯${RESET}`;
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

function renderCompactSession(s: ActiveSessionView, inner: number): string[] {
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
    rightMeta = `${FG_AMBER}${BOLD}Waiting for you${RESET}  ${BOLD}${pctColor}${pct}${RESET}`;
  } else if (s.status === 'overrunning') {
    const overM = Math.max(1, Math.round(s.overrunMs / 60_000));
    rightMeta = `${FG_ROSE_SOFT}Overrunning (+${overM}m)${RESET}  ${BOLD}${pctColor}${pct}${RESET}`;
  } else {
    rightMeta = `${FG_WHITE}${formatEtaShort(s.etaMinMs, s.etaMaxMs)}${RESET} ${FG_MUTED}· ${formatWallClock(s.finishAtIso)}${RESET}  ${BOLD}${pctColor}${pct}${RESET}`;
  }

  const maxLeft = Math.max(16, inner - visibleLen(rightMeta) - 3);
  const titlePlain = `${s.toolDisplayName} · ${s.chatName}`;
  const leftTitle =
    titlePlain.length <= maxLeft
      ? `${BOLD}${FG_WHITE}${s.toolDisplayName}${RESET} ${FG_MUTED}·${RESET} ${FG_SECONDARY}${s.chatName}${RESET}`
      : `${BOLD}${FG_WHITE}${s.toolDisplayName}${RESET} ${FG_MUTED}·${RESET} ${FG_SECONDARY}${truncatePlain(s.chatName, Math.max(8, maxLeft - s.toolDisplayName.length - 3))}${RESET}`;

  const row1 = splitRow(leftTitle, rightMeta, inner);
  const row2 = renderSmoothBar(s.progressPct, inner, s.status);

  const phaseTag = `${FG_ICE_CORE}${s.currentPhase}${RESET}`;
  const modelPlain = truncatePlain(s.model, 24);
  const maxTask = Math.max(12, inner - modelPlain.length - s.currentPhase.length - 7);
  const row3Left = `${phaseTag} ${FG_MUTED}· ${truncatePlain(s.currentTask, maxTask)}${RESET}`;
  const row3Right = `${FG_MUTED}${modelPlain}${RESET}`;
  const row3 = splitRow(row3Left, row3Right, inner);

  return [row1, row2, row3];
}

export function renderHudFrame(
  snapshot: DashboardSnapshot,
  cols: number = 92,
  dashboardUrl: string = 'http://localhost:4310'
): string {
  const width = Math.max(58, Math.min(96, cols));
  const inner = width - 4;
  const lines: string[] = [];

  // Single unified rounded Arctic Ice frame
  lines.push(frameTop(width));

  // Sleek Arctic Ice header bar
  const modeTag =
    snapshot.mode === 'demo'
      ? `${FG_ICE_BRIGHT}DEMO${RESET}`
      : `${FG_EMERALD}● LIVE${RESET}`;
  let heroRight: string;
  if (snapshot.activeCount >= 2 && snapshot.allDoneByIso) {
    heroRight = `${FG_ICE_BRIGHT}${BOLD}ALL DONE BY ${formatWallClock(snapshot.allDoneByIso)}${RESET} ${FG_MUTED}(${snapshot.activeCount} running)${RESET}`;
  } else if (snapshot.sessions.length === 1 && snapshot.sessions[0].finishAtIso) {
    heroRight = `${FG_WHITE}Done around ${BOLD}${FG_ICE_BRIGHT}${formatWallClock(snapshot.sessions[0].finishAtIso)}${RESET}`;
  } else {
    heroRight = `${FG_MUTED}${truncatePlain(dashboardUrl, 28)}${RESET}`;
  }

  const heroLeft = `${FG_ICE_CORE}${BOLD}◆${RESET} ${BOLD}${FG_WHITE}LYNX${FG_ICE_BRIGHT}PACE${RESET}  ${modeTag}`;
  lines.push(frameRow(splitRow(heroLeft, heroRight, inner), width, BG_HEADER));
  lines.push(frameDivider(width));

  // Build body rows first so we can vertically center the background Lynx watermark behind them
  const bodyRows: string[] = [];

  if (snapshot.sessions.length === 0) {
    bodyRows.push('');
    bodyRows.push('');
    bodyRows.push('');
    bodyRows.push(`${FG_WHITE}${BOLD}Watching local AI coding sessions…${RESET}`);
    bodyRows.push(`${FG_SECONDARY}Start a prompt in Antigravity, Codex, Claude Code, Gemini CLI, or Cursor.${RESET}`);
    bodyRows.push(`${FG_MUTED}Or preview right away: ${FG_ICE_BRIGHT}npx github:Zefa77/lynxpace --demo${RESET}`);
    bodyRows.push('');
    bodyRows.push('');
    bodyRows.push('');
    bodyRows.push('');
    bodyRows.push('');
    bodyRows.push('');
    bodyRows.push('');
  } else {
    const visible = snapshot.sessions.slice(0, 4);
    bodyRows.push('');
    visible.forEach((session, idx) => {
      for (const line of renderCompactSession(session, inner)) {
        bodyRows.push(line);
      }
      if (idx < visible.length - 1) {
        bodyRows.push('');
      }
    });
    if (snapshot.sessions.length > visible.length) {
      bodyRows.push('');
      bodyRows.push(
        `${FG_MUTED}+${snapshot.sessions.length - visible.length} more active — open ${dashboardUrl}${RESET}`
      );
    }
    bodyRows.push('');

    // Ensure at least 13 body rows so the full Lynx watermark silhouette breathes cleanly behind cards
    while (bodyRows.length < LYNX_WATERMARK.length) {
      bodyRows.push('');
    }
  }

  const wmStartRow = Math.floor((bodyRows.length - LYNX_WATERMARK.length) / 2);

  bodyRows.forEach((rowContent, idx) => {
    const wmIdx = idx - wmStartRow;
    const wmLine =
      wmIdx >= 0 && wmIdx < LYNX_WATERMARK.length ? LYNX_WATERMARK[wmIdx] : null;
    const isEyeRow = wmIdx === 5 || wmIdx === 6;
    lines.push(frameRow(rowContent, width, '', wmLine, isEyeRow));
  });

  lines.push(frameDivider(width));
  const muteText = snapshot.muted ? 'M Unmute' : 'M Mute';
  const xpTag =
    snapshot.accuracy7d.accuracyPct !== null
      ? `Lv.${snapshot.xp.level} · ${snapshot.accuracy7d.accuracyPct}% 7d`
      : `Lv.${snapshot.xp.level}`;
  const footLeft = `${FG_MUTED}[${muteText}]  [Q Quit]  ${FG_SECONDARY}${xpTag}${RESET}`;
  const footRight = `${FG_MUTED}${truncatePlain(dashboardUrl, Math.max(18, inner - visibleLen(footLeft) - 2))}${RESET}`;
  lines.push(frameRow(splitRow(footLeft, footRight, inner), width));
  lines.push(frameBottom(width));

  return lines.join('\n');
}
