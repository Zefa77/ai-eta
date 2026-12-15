import type { ActiveSessionView, CompletedRunRecord, Phase, PhaseDurations } from '../types';
import { formatDuration, formatRelativeAgo, TOOL_NAMES } from '../utils/format';
import { ToolLogo } from './ToolLogo';

interface PhaseBreakdownProps {
  sessions: ActiveSessionView[];
  recentRuns: CompletedRunRecord[];
}

const PHASES: Array<{ key: Phase; label: string; className: string }> = [
  { key: 'thinking', label: 'Thinking', className: 'phase-bar__thinking' },
  { key: 'reading', label: 'Reading', className: 'phase-bar__reading' },
  { key: 'coding', label: 'Coding', className: 'phase-bar__coding' },
  { key: 'commands', label: 'Commands', className: 'phase-bar__commands' },
];

function PhaseRow({
  tool,
  title,
  model,
  totalMs,
  subtitle,
  phases,
}: {
  tool: CompletedRunRecord['tool'];
  title: string;
  model: string;
  totalMs: number;
  subtitle: string;
  phases: PhaseDurations;
}) {
  const sum = Math.max(
    1,
    phases.thinking + phases.reading + phases.coding + phases.commands
  );

  return (
    <div className="phase-row">
      <div className="phase-row__top">
        <div className="phase-row__id">
          <ToolLogo tool={tool} size={16} />
          <span className="phase-row__tool">{TOOL_NAMES[tool]}</span>
          <span className="sep">·</span>
          <span className="phase-row__title" title={title}>{title}</span>
          <code className="phase-row__model">{model}</code>
        </div>
        <div className="phase-row__meta tabular-nums">
          <strong>{formatDuration(totalMs)}</strong>
          <span className="sep">·</span>
          <span>{subtitle}</span>
        </div>
      </div>

      <div className="phase-bar" aria-label={`Phase breakdown for ${title}`}>
        {PHASES.map((p) => {
          const pct = (phases[p.key] / sum) * 100;
          if (pct < 1) return null;
          return (
            <div
              key={p.key}
              className={`phase-bar__seg ${p.className}`}
              style={{ width: `${pct.toFixed(1)}%` }}
              title={`${p.label}: ${formatDuration(phases[p.key])} (${Math.round(pct)}%)`}
            />
          );
        })}
      </div>

      <div className="phase-row__values tabular-nums">
        {PHASES.map((p) => {
          const pct = Math.round((phases[p.key] / sum) * 100);
          return (
            <span key={p.key} className="phase-row__chip">
              <span className={`phase-dot ${p.className}`} />
              <span>{p.label}</span>
              <strong>{pct}%</strong>
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function PhaseBreakdown({ sessions, recentRuns }: PhaseBreakdownProps) {
  const items = [
    ...sessions.slice(0, 2).map((s) => ({
      key: `live-${s.sessionId}`,
      tool: s.tool,
      title: s.chatName,
      model: s.model,
      totalMs: s.elapsedMs,
      subtitle: 'Live now',
      phases: s.phaseDurations,
    })),
    ...recentRuns.slice(0, 5).map((r) => ({
      key: r.id,
      tool: r.tool,
      title: r.chatName,
      model: r.model,
      totalMs: r.activeDurationMs,
      subtitle: formatRelativeAgo(r.finishedAtMs),
      phases: r.phaseDurations,
    })),
  ].slice(0, 6);

  return (
    <section className="panel">
      <div className="panel__header">
        <div>
          <h2 className="panel__title">Where the Minutes Went</h2>
          <p className="panel__desc">
            Active time split across thinking, reading, coding, and terminal commands
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="empty-inline">
          Complete a run or launch <code>lynxpace --demo</code> to see per-phase time breakdowns.
        </div>
      ) : (
        <div className="phase-list">
          {items.map(({ key, ...rest }) => (
            <PhaseRow key={key} {...rest} />
          ))}
        </div>
      )}
    </section>
  );
}
