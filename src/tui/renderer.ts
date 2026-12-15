import type { ActiveSessionView, DashboardSnapshot } from '../types.js';

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const FG_WHITE = '\x1b[38;2;245;240;241m';
const FG_MUTED = '\x1b[38;2;154;142;146m';
const FG_DIM = '\x1b[38;2;96;86;90m';
const FG_CRIMSON = '\x1b[38;2;225;45;68m';
const FG_CRIMSON_BRIGHT = '\x1b[38;2;255;78;98m';
const FG_CRIMSON_DEEP = '\x1b[38;2;158;24;42m';
const FG_AMBER = '\x1b[38;2;245;176;65m';
const FG_EMERALD = '\x1b[38;2;72;201;146m';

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

function truncate(text: string, maxLen: number): string {
  if (maxLen <= 1) return '';
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(1, maxLen - 1))}…`;
}

function renderSegmentedBar(
  progressPct: number,
  width: number,
  status: ActiveSessionView['status']
): string {
  const segments = Math.max(12, Math.min(36, Math.floor(width / 2)));
  const filled = Math.round((Math.min(100, Math.max(0, progressPct)) / 100) * segments);
  const parts: string[] = [];

  for (let i = 0; i < segments; i++) {
    if (i < filled) {
      const color =
        status === 'done'
          ? FG_EMERALD
          : status === 'waiting'
            ? FG_AMBER
            : i >= filled - 2
              ? FG_CRIMSON_BRIGHT
              : i >= Math.floor(filled * 0.45)
                ? FG_CRIMSON
                : FG_CRIMSON_DEEP;
      parts.push(`${color}━━${RESET}`);
    } else {
      parts.push(`${FG_DIM}──${RESET}`);
    }
  }
  return parts.join(' ');
}

function renderSessionBlock(s: ActiveSessionView, width: number): string[] {
  const innerWidth = Math.max(36, width - 4);
  const pctLabel = `${Math.round(s.progressPct)}%`;
  const stepSuffix =
    s.stepsCompleted !== null && s.stepsTotal !== null
      ? `  (${s.stepsCompleted}/${s.stepsTotal})`
      : '';

  const statusTag =
    s.status === 'overrunning'
      ? `${FG_CRIMSON_BRIGHT}${BOLD}OVERRUNNING${RESET}`
      : s.status === 'waiting'
        ? `${FG_AMBER}${BOLD}WAITING${RESET}`
        : s.status === 'done'
          ? `${FG_EMERALD}${BOLD}DONE${RESET}`
          : `${FG_CRIMSON}● LIVE${RESET}`;

  // 1. Top row: Client + Chat + Model
  const headerPlain = `${s.toolDisplayName}  ·  ${s.chatName}`;
  const headerTrimmed = truncate(headerPlain, Math.max(18, innerWidth - s.model.length - 14));
  const line1 = `  ${BOLD}${FG_WHITE}${headerTrimmed}${RESET}  ${FG_MUTED}${truncate(s.model, 26)}${RESET}  ${statusTag}`;

  // 2. Task + % done
  const taskTrimmed = truncate(
    `${s.currentTask}${stepSuffix}`,
    Math.max(16, innerWidth - pctLabel.length - 4)
  );
  const gap = Math.max(1, innerWidth - taskTrimmed.length - pctLabel.length);
  const line2 = `  ${FG_MUTED}${taskTrimmed}${RESET}${' '.repeat(gap)}${BOLD}${FG_CRIMSON_BRIGHT}${pctLabel}${RESET}`;

  // 3. Smooth glowing dark-red segmented bar
  const barWidth = Math.max(24, Math.min(innerWidth, 68));
  const line3 = `  ${renderSegmentedBar(s.progressPct, barWidth, s.status)}`;

  // 4. Time estimate + wall-clock finish + elapsed
  let timingPlain: string;
  if (s.status === 'done') {
    timingPlain = `Completed in ${formatDurationShort(s.elapsedMs)}  •  Finished ${formatWallClock(s.finishAtIso)}`;
  } else if (s.status === 'waiting') {
    timingPlain = `Paused waiting for input  •  Elapsed ${formatDurationShort(s.elapsedMs)}`;
  } else if (s.status === 'overrunning') {
    const overMins = Math.max(1, Math.round(s.overrunMs / 60_000));
    timingPlain = `Overrunning (+${overMins}m)  •  Est. ${formatEtaRange(s.etaMinMs, s.etaMaxMs)}  •  Elapsed ${formatDurationShort(s.elapsedMs)}`;
  } else {
    timingPlain = `Est. ${formatEtaRange(s.etaMinMs, s.etaMaxMs)}  •  Done around ${formatWallClock(s.finishAtIso)}  •  Elapsed ${formatDurationShort(s.elapsedMs)}  •  ${s.confidence} conf.`;
  }
  const line4 = `  ${FG_MUTED}${truncate(timingPlain, innerWidth)}${RESET}`;

  return [line1, line2, line3, line4];
}

export function renderHudFrame(
  snapshot: DashboardSnapshot,
  cols: number = 96,
  dashboardUrl: string = 'http://localhost:4310'
): string {
  const width = Math.max(54, Math.min(110, cols));
  const rule = `${FG_DIM}${'─'.repeat(width)}${RESET}`;
  const lines: string[] = [];

  const modeBadge =
    snapshot.mode === 'demo'
      ? `${FG_CRIMSON_BRIGHT}${BOLD}DEMO${RESET}`
      : `${FG_CRIMSON}LIVE${RESET}`;
  const accStr =
    snapshot.accuracy7d.accuracyPct !== null
      ? `${snapshot.accuracy7d.accuracyPct}% accurate (7d)`
      : 'Calibrating';
  const xpStr = `Lv.${snapshot.xp.level} · ${snapshot.xp.totalHours}h AI`;

  lines.push(
    `  ${BOLD}${FG_CRIMSON_BRIGHT}ai-eta${RESET} ${modeBadge}  ${FG_MUTED}${truncate(dashboardUrl, 30)}  ·  ${accStr}  ·  ${xpStr}${RESET}`
  );
  lines.push(rule);

  if (snapshot.activeCount >= 2 && snapshot.allDoneByIso) {
    lines.push(
      `  ${BOLD}${FG_CRIMSON_BRIGHT}ALL DONE BY ${formatWallClock(snapshot.allDoneByIso)}${RESET}  ${FG_MUTED}(${snapshot.activeCount} active agents running concurrently)${RESET}`
    );
    lines.push(rule);
  }

  if (snapshot.sessions.length === 0) {
    lines.push('');
    lines.push(
      `  ${FG_WHITE}${BOLD}Watching local AI coding sessions…${RESET}`
    );
    lines.push(
      `  ${FG_MUTED}Start a prompt in Antigravity, Codex, Claude Code, Gemini CLI, or Cursor.${RESET}`
    );
    lines.push(
      `  ${FG_MUTED}Or preview immediately with: ${FG_WHITE}npx ai-eta --demo${RESET}`
    );
    lines.push('');
  } else {
    for (const session of snapshot.sessions.slice(0, 6)) {
      lines.push(...renderSessionBlock(session, width));
      lines.push('');
    }
  }

  lines.push(rule);
  const muteLabel = snapshot.muted ? 'Chime: Muted' : 'Chime: On';
  lines.push(
    `  ${FG_DIM}[m] ${muteLabel}   [q] Quit   Dashboard: ${dashboardUrl}${RESET}`
  );

  return lines.join('\n');
}
