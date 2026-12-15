import type { ActiveSessionView, DashboardSnapshot, ToolId } from '../types.js';

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';

// Truecolor foregrounds (obsidian & crimson palette)
const FG_WHITE = '\x1b[38;2;245;239;240m';
const FG_SECONDARY = '\x1b[38;2;172;156;161m';
const FG_MUTED = '\x1b[38;2;118;104;108m';
const FG_BORDER = '\x1b[38;2;72;54;60m';
const FG_BORDER_CRIMSON = '\x1b[38;2;176;30;54m';
const FG_BORDER_AMBER = '\x1b[38;2;196;140;44m';
const FG_BORDER_EMERALD = '\x1b[38;2;46;156;108m';
const FG_CRIMSON_BRIGHT = '\x1b[38;2;255;78;102m';
const FG_CRIMSON_SOFT = '\x1b[38;2;255;146;162m';
const FG_AMBER = '\x1b[38;2;245;182;66m';
const FG_EMERALD = '\x1b[38;2;72;212;148m';
const FG_TRACK = '\x1b[38;2;46;36;42m';

// Truecolor backgrounds for subtle pills & header bands
const BG_HEADER = '\x1b[48;2;26;13;17m';
const BG_PILL_CRIMSON = '\x1b[48;2;64;16;26m';
const BG_PILL_OVERRUN = '\x1b[48;2;118;18;36m';
const BG_PILL_AMBER = '\x1b[48;2;62;44;14m';
const BG_PILL_EMERALD = '\x1b[48;2;16;56;38m';
const BG_PILL_DARK = '\x1b[48;2;32;25;30m';

// Smooth 6-stop dark-red -> glowing crimson gradient
const CRIMSON_STOPS = [
  '\x1b[38;2;102;14;28m',
  '\x1b[38;2;140;20;39m',
  '\x1b[38;2;178;26;50m',
  '\x1b[38;2;214;34;62m',
  '\x1b[38;2;240;56;84m',
  '\x1b[38;2;255;108;128m',
];

const TOOL_BADGES: Record<ToolId, { code: string; fg: string }> = {
  antigravity: { code: 'AG', fg: '\x1b[38;2;255;92;116m' },
  codex: { code: 'CX', fg: '\x1b[38;2;235;230;232m' },
  'claude-code': { code: 'CC', fg: '\x1b[38;2;238;154;110m' },
  'gemini-cli': { code: 'GM', fg: '\x1b[38;2;140;180;255m' },
  cursor: { code: 'CU', fg: '\x1b[38;2;204;196;200m' },
};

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
  const leftLen = visibleLen(left);
  const rightLen = visibleLen(right);
  const gap = Math.max(1, innerWidth - leftLen - rightLen);
  return `${left}${' '.repeat(gap)}${right}`;
}

function boxTop(width: number, borderColor: string, title?: string): string {
  const inner = width - 2;
  if (!title) {
    return `${borderColor}╭${'─'.repeat(inner)}╮${RESET}`;
  }
  const titleLen = visibleLen(title);
  const rightFill = Math.max(1, inner - titleLen - 3);
  return `${borderColor}╭─ ${RESET}${title}${borderColor} ${'─'.repeat(rightFill)}╮${RESET}`;
}

function boxRow(
  content: string,
  width: number,
  borderColor: string,
  rowBg: string = ''
): string {
  const inner = width - 4; // 1 border + 1 space padding on each side
  const padded = padRightVisible(content, inner);
  if (rowBg) {
    return `${borderColor}│${RESET}${rowBg} ${padded} ${RESET}${borderColor}│${RESET}`;
  }
  return `${borderColor}│${RESET} ${padded} ${borderColor}│${RESET}`;
}

function boxBottom(width: number, borderColor: string): string {
  return `${borderColor}╰${'─'.repeat(width - 2)}╯${RESET}`;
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

export function formatEtaRange(minMs: number, maxMs: number): string {
  const minM = Math.max(1, Math.round(minMs / 60_000));
  const maxM = Math.max(minM, Math.round(maxMs / 60_000));
  if (maxMs < 90_000) {
    const lo = Math.max(5, Math.round(minMs / 1000));
    const hi = Math.max(lo + 5, Math.round(maxMs / 1000));
    return `${lo}–${hi}s left`;
  }
  if (minM === maxM) return `~${minM} min left`;
  return `${minM}–${maxM} min left`;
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
  const frac = exactFilled - fullCells;
  const hasHalf = frac >= 0.35 && fullCells < barWidth;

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
      const tipColor =
        status === 'done'
          ? FG_EMERALD
          : status === 'waiting'
            ? FG_AMBER
            : CRIMSON_STOPS[CRIMSON_STOPS.length - 1];
      out += `${tipColor}╸${RESET}`;
    } else {
      out += `${FG_TRACK}─${RESET}`;
    }
  }
  return out;
}

function renderSessionCard(s: ActiveSessionView, width: number): string[] {
  const inner = width - 4;
  const badge = TOOL_BADGES[s.tool];

  const borderColor =
    s.status === 'overrunning'
      ? FG_BORDER_CRIMSON
      : s.status === 'waiting'
        ? FG_BORDER_AMBER
        : s.status === 'done'
          ? FG_BORDER_EMERALD
          : FG_BORDER;

  const statusPill =
    s.status === 'overrunning'
      ? `${BG_PILL_OVERRUN}${FG_WHITE}${BOLD} ▲ OVERRUN +${Math.max(1, Math.round(s.overrunMs / 60_000))}m ${RESET}`
      : s.status === 'waiting'
        ? `${BG_PILL_AMBER}${FG_AMBER}${BOLD} ⏸ WAITING ${RESET}`
        : s.status === 'done'
          ? `${BG_PILL_EMERALD}${FG_EMERALD}${BOLD} ✓ DONE ${RESET}`
          : `${BG_PILL_CRIMSON}${FG_CRIMSON_SOFT}${BOLD} ● LIVE ${RESET}`;

  const statusPillLen = visibleLen(statusPill);
  const modelText = truncatePlain(s.model, 24);
  const toolChip = `${BG_PILL_DARK}${badge.fg}${BOLD} ${badge.code} ${RESET}`;
  const availableTitleLen = Math.max(
    12,
    inner - visibleLen(toolChip) - s.toolDisplayName.length - modelText.length - statusPillLen - 9
  );
  const chatTrimmed = truncatePlain(s.chatName, availableTitleLen);

  const row1Left = `${toolChip} ${BOLD}${FG_WHITE}${s.toolDisplayName}${RESET} ${FG_MUTED}·${RESET} ${FG_WHITE}${chatTrimmed}${RESET}  ${FG_MUTED}${modelText}${RESET}`;
  const row1 = splitRow(row1Left, statusPill, inner);

  // Row 2: phase tag + current task + step count + % done
  const phaseLabel =
    s.currentPhase.charAt(0).toUpperCase() + s.currentPhase.slice(1);
  const phasePill = `${BG_PILL_DARK}${FG_SECONDARY} ${phaseLabel} ${RESET}`;
  const stepText =
    s.stepsCompleted !== null && s.stepsTotal !== null
      ? ` ${FG_MUTED}(${s.stepsCompleted}/${s.stepsTotal})${RESET}`
      : '';
  const pctStr = `${Math.round(s.progressPct)}%`;
  const pctColor =
    s.status === 'done'
      ? FG_EMERALD
      : s.status === 'waiting'
        ? FG_AMBER
        : FG_CRIMSON_BRIGHT;
  const pctStyled = `${BOLD}${pctColor}${pctStr}${RESET}`;

  const taskMax = Math.max(
    10,
    inner - visibleLen(phasePill) - visibleLen(stepText) - pctStr.length - 4
  );
  const row2Left = `${phasePill} ${FG_SECONDARY}${truncatePlain(s.currentTask, taskMax)}${RESET}${stepText}`;
  const row2 = splitRow(row2Left, pctStyled, inner);

  // Row 3: smooth full-width glowing crimson bar
  const row3 = renderSmoothBar(s.progressPct, inner, s.status);

  // Row 4: honest ETA range + wall-clock finish + elapsed + confidence
  let timingText: string;
  if (s.status === 'done') {
    timingText = `${FG_EMERALD}Completed in ${formatDurationShort(s.elapsedMs)}${RESET}  ${FG_MUTED}•  Finished ${formatWallClock(s.finishAtIso)}${RESET}`;
  } else if (s.status === 'waiting') {
    timingText = `${FG_AMBER}Timer paused until you reply${RESET}  ${FG_MUTED}•  Elapsed ${formatDurationShort(s.elapsedMs)}${RESET}`;
  } else if (s.status === 'overrunning') {
    timingText = `${FG_CRIMSON_SOFT}Overrunning (+${Math.max(1, Math.round(s.overrunMs / 60_000))}m)${RESET}  ${FG_MUTED}•  Est. ${formatEtaRange(s.etaMinMs, s.etaMaxMs)}  •  Elapsed ${formatDurationShort(s.elapsedMs)}${RESET}`;
  } else {
    timingText = `${FG_WHITE}Est. ${formatEtaRange(s.etaMinMs, s.etaMaxMs)}${RESET}  ${FG_MUTED}•${RESET}  ${FG_SECONDARY}Done around ${FG_WHITE}${formatWallClock(s.finishAtIso)}${RESET}  ${FG_MUTED}•  Elapsed ${formatDurationShort(s.elapsedMs)}${RESET}`;
  }

  const confLabel = `${FG_MUTED}${s.confidence} conf.${RESET}`;
  const maxTiming = Math.max(16, inner - visibleLen(confLabel) - 2);
  const safeTiming =
    visibleLen(timingText) > maxTiming
      ? `${FG_SECONDARY}${truncatePlain(stripAnsi(timingText), maxTiming)}${RESET}`
      : timingText;
  const row4 = splitRow(safeTiming, confLabel, inner);

  return [
    boxTop(width, borderColor),
    boxRow(row1, width, borderColor),
    boxRow(row2, width, borderColor),
    boxRow(row3, width, borderColor),
    boxRow(row4, width, borderColor),
    boxBottom(width, borderColor),
  ];
}

export function renderHudFrame(
  snapshot: DashboardSnapshot,
  cols: number = 96,
  dashboardUrl: string = 'http://localhost:4310'
): string {
  const width = Math.max(58, Math.min(108, cols));
  const inner = width - 4;
  const lines: string[] = [];

  // Cockpit Header Box
  const modePill =
    snapshot.mode === 'demo'
      ? `${BG_PILL_CRIMSON}${FG_CRIMSON_SOFT}${BOLD} DEMO ${RESET}`
      : `${BG_PILL_DARK}${FG_EMERALD}${BOLD} ● LIVE ${RESET}`;

  const accText =
    snapshot.accuracy7d.accuracyPct !== null
      ? `${snapshot.accuracy7d.accuracyPct}% acc (7d)`
      : 'Calibrating';
  const xpText = `Lv.${snapshot.xp.level} · ${snapshot.xp.totalHours}h AI`;

  const headLeft = `${FG_CRIMSON_BRIGHT}${BOLD}◆ ai-eta${RESET}  ${modePill}  ${FG_SECONDARY}${accText}${RESET}  ${FG_MUTED}·${RESET}  ${FG_SECONDARY}${xpText}${RESET}`;
  const headRight = `${FG_MUTED}${truncatePlain(dashboardUrl, Math.max(16, inner - visibleLen(headLeft) - 2))}${RESET}`;

  lines.push(boxTop(width, FG_BORDER_CRIMSON));
  lines.push(boxRow(splitRow(headLeft, headRight, inner), width, FG_BORDER_CRIMSON, BG_HEADER));
  lines.push(boxBottom(width, FG_BORDER_CRIMSON));

  // Combined "All Done By" Banner when 2+ agents run concurrently
  if (snapshot.activeCount >= 2 && snapshot.allDoneByIso) {
    const left = `${FG_CRIMSON_BRIGHT}${BOLD}● ALL DONE BY ${formatWallClock(snapshot.allDoneByIso)}${RESET}`;
    const waitStr =
      snapshot.waitingCount > 0 ? `  ·  ${FG_AMBER}${snapshot.waitingCount} waiting${RESET}` : '';
    const right = `${FG_SECONDARY}${snapshot.activeCount} active agents${RESET}${waitStr}`;
    lines.push(boxTop(width, FG_BORDER_CRIMSON));
    lines.push(boxRow(splitRow(left, right, inner), width, FG_BORDER_CRIMSON));
    lines.push(boxBottom(width, FG_BORDER_CRIMSON));
  }

  // Active Session Cards or Empty Idle Card
  if (snapshot.sessions.length === 0) {
    lines.push(boxTop(width, FG_BORDER));
    lines.push(boxRow('', width, FG_BORDER));
    lines.push(
      boxRow(
        `${FG_WHITE}${BOLD}Watching local AI coding sessions…${RESET}`,
        width,
        FG_BORDER
      )
    );
    lines.push(
      boxRow(
        `${FG_SECONDARY}Start a prompt in Antigravity, Codex, Claude Code, Gemini CLI, or Cursor.${RESET}`,
        width,
        FG_BORDER
      )
    );
    lines.push(
      boxRow(
        `${FG_MUTED}Or preview all 5 agents right away: ${FG_WHITE}npx ai-eta --demo${RESET}`,
        width,
        FG_BORDER
      )
    );
    lines.push(boxRow('', width, FG_BORDER));
    lines.push(boxBottom(width, FG_BORDER));
  } else {
    for (const session of snapshot.sessions.slice(0, 5)) {
      lines.push(...renderSessionCard(session, width));
    }
  }

  // Cockpit Footer Bar
  const muteKey = snapshot.muted
    ? `${BG_PILL_DARK}${FG_MUTED} M ${RESET} ${FG_MUTED}Chime: Muted${RESET}`
    : `${BG_PILL_DARK}${FG_WHITE} M ${RESET} ${FG_SECONDARY}Chime: On${RESET}`;
  const quitKey = `${BG_PILL_DARK}${FG_WHITE} Q ${RESET} ${FG_SECONDARY}Quit${RESET}`;
  const footLeft = `${muteKey}   ${quitKey}`;
  const footRight = `${FG_MUTED}Web Dashboard: ${FG_SECONDARY}${dashboardUrl}${RESET}`;
  lines.push(` ${splitRow(footLeft, footRight, width - 2)}`);

  return lines.join('\n');
}
