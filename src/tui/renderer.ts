import type { ActiveSessionView, DashboardSnapshot } from '../types.js';

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';

const FG_WHITE = '\x1b[38;2;245;239;240m';
const FG_SECONDARY = '\x1b[38;2;172;156;161m';
const FG_MUTED = '\x1b[38;2;118;104;108m';
const FG_BORDER = '\x1b[38;2;92;36;48m';
const FG_DIVIDER = '\x1b[38;2;56;42;48m';
const FG_CRIMSON_BRIGHT = '\x1b[38;2;255;78;102m';
const FG_CRIMSON_SOFT = '\x1b[38;2;255;146;162m';
const FG_AMBER = '\x1b[38;2;245;182;66m';
const FG_EMERALD = '\x1b[38;2;72;212;148m';
const FG_TRACK = '\x1b[38;2;46;36;42m';

const BG_HEADER = '\x1b[48;2;24;11;15m';

const CRIMSON_STOPS = [
  '\x1b[38;2;108;16;30m',
  '\x1b[38;2;148;22;41m',
  '\x1b[38;2;186;28;52m',
  '\x1b[38;2;222;36;64m',
  '\x1b[38;2;244;62;88m',
  '\x1b[38;2;255;110;130m',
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

function frameTop(width: number): string {
  return `${FG_BORDER}╭${'─'.repeat(width - 2)}╮${RESET}`;
}

function frameDivider(width: number): string {
  return `${FG_BORDER}├${FG_DIVIDER}${'─'.repeat(width - 2)}${FG_BORDER}┤${RESET}`;
}

function frameRow(content: string, width: number, bg: string = ''): string {
  const inner = width - 4;
  const padded = padRightVisible(content, inner);
  if (bg) {
    return `${FG_BORDER}│${RESET}${bg} ${padded} ${RESET}${FG_BORDER}│${RESET}`;
  }
  return `${FG_BORDER}│${RESET} ${padded} ${FG_BORDER}│${RESET}`;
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

  let out = '';
  for (let i = 0; i < barWidth; i++) {
    if (i < fullCells) {
      if (status === 'done') {
        out += `${FG_EMERALD}━${RESET}`;
      } else if (status === 'waiting') {
        out += `${FG_AMBER}━${RESET}`;
      } else {
        const stopIdx = Math.min(
          CRIMSON_STOPS.length - 1,
          Math.floor((i / Math.max(1, fullCells - 1)) * (CRIMSON_STOPS.length - 1))
        );
        out += `${CRIMSON_STOPS[stopIdx]}━${RESET}`;
      }
    } else if (i === fullCells && hasHalf) {
      const tip =
        status === 'done'
          ? FG_EMERALD
          : status === 'waiting'
            ? FG_AMBER
            : CRIMSON_STOPS[CRIMSON_STOPS.length - 1];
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
        : FG_CRIMSON_BRIGHT;

  let rightMeta: string;
  if (s.status === 'done') {
    rightMeta = `${FG_EMERALD}${BOLD}Done${RESET} ${FG_MUTED}in ${formatDurationShort(s.elapsedMs)}${RESET}`;
  } else if (s.status === 'waiting') {
    rightMeta = `${FG_AMBER}${BOLD}Waiting for you${RESET}  ${BOLD}${pctColor}${pct}${RESET}`;
  } else if (s.status === 'overrunning') {
    const overM = Math.max(1, Math.round(s.overrunMs / 60_000));
    rightMeta = `${FG_CRIMSON_SOFT}Overrunning (+${overM}m)${RESET}  ${BOLD}${pctColor}${pct}${RESET}`;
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
  const row3Left = `${FG_MUTED}${truncatePlain(s.currentTask, Math.max(14, inner - s.model.length - 4))}${RESET}`;
  const row3Right = `${FG_MUTED}${truncatePlain(s.model, 24)}${RESET}`;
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

  // Single unified rounded frame
  lines.push(frameTop(width));

  // Calm hero header bar
  const modeTag = snapshot.mode === 'demo' ? `${FG_CRIMSON_SOFT}DEMO${RESET}` : `${FG_EMERALD}LIVE${RESET}`;
  let heroRight: string;
  if (snapshot.activeCount >= 2 && snapshot.allDoneByIso) {
    heroRight = `${FG_CRIMSON_BRIGHT}${BOLD}ALL DONE BY ${formatWallClock(snapshot.allDoneByIso)}${RESET} ${FG_MUTED}(${snapshot.activeCount} running)${RESET}`;
  } else if (snapshot.sessions.length === 1 && snapshot.sessions[0].finishAtIso) {
    heroRight = `${FG_WHITE}Done around ${BOLD}${formatWallClock(snapshot.sessions[0].finishAtIso)}${RESET}`;
  } else {
    heroRight = `${FG_MUTED}${truncatePlain(dashboardUrl, 28)}${RESET}`;
  }

  const heroLeft = `${FG_CRIMSON_BRIGHT}${BOLD}◆ Lynxpace${RESET}  ${modeTag}`;
  lines.push(frameRow(splitRow(heroLeft, heroRight, inner), width, BG_HEADER));
  lines.push(frameDivider(width));

  if (snapshot.sessions.length === 0) {
    lines.push(frameRow('', width));
    lines.push(frameRow(`${FG_WHITE}${BOLD}Watching local AI coding sessions…${RESET}`, width));
    lines.push(frameRow(`${FG_SECONDARY}Start a prompt in Antigravity, Codex, Claude Code, Gemini CLI, or Cursor.${RESET}`, width));
    lines.push(frameRow(`${FG_MUTED}Or preview right away: ${FG_WHITE}node dist/cli.js --demo${RESET}`, width));
    lines.push(frameRow('', width));
  } else {
    const visible = snapshot.sessions.slice(0, 4);
    lines.push(frameRow('', width));
    visible.forEach((session, idx) => {
      for (const line of renderCompactSession(session, inner)) {
        lines.push(frameRow(line, width));
      }
      if (idx < visible.length - 1) {
        lines.push(frameRow('', width));
      }
    });
    if (snapshot.sessions.length > visible.length) {
      lines.push(frameRow('', width));
      lines.push(
        frameRow(
          `${FG_MUTED}+${snapshot.sessions.length - visible.length} more active — open ${dashboardUrl}${RESET}`,
          width
        )
      );
    }
    lines.push(frameRow('', width));
  }

  lines.push(frameDivider(width));
  const muteText = snapshot.muted ? 'M Unmute' : 'M Mute';
  const footLeft = `${FG_MUTED}[${muteText}]  [Q Quit]${RESET}`;
  const footRight = `${FG_MUTED}${truncatePlain(dashboardUrl, Math.max(18, inner - visibleLen(footLeft) - 2))}${RESET}`;
  lines.push(frameRow(splitRow(footLeft, footRight, inner), width));
  lines.push(frameBottom(width));

  return lines.join('\n');
}
