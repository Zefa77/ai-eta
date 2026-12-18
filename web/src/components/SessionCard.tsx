import type { ActiveSessionView } from '../types';
import {
  formatDuration,
  formatWallClock,
} from '../utils/format';
import { IconCheck, IconPause } from './Icons';
import { ToolLogo } from './ToolLogo';
import { XpProgressBar } from './XpProgressBar';

interface SessionCardProps {
  session: ActiveSessionView;
}

function formatSecondsShort(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s >= 60) {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
  }
  return `${s}s`;
}

export function SessionCard({ session }: SessionCardProps) {
  const pct = Math.round(session.progressPct);
  const [lowSec, highSec] = session.etaRange;
  const isWarmingUp =
    session.status === 'running' &&
    session.etaSeconds === 0 &&
    session.etaReason === 'warming up...';

  const statusLabel =
    session.status === 'waiting'
      ? 'Waiting'
      : session.status === 'done'
        ? 'Done'
        : session.etaStatus;

  const reasonText = session.etaReason || session.currentTask;

  return (
    <article className={`session-card session-card--${session.status}`}>
      {/* 1. Top row: Logo + Tool & Chat + Model on left, Status + Delta pill + % on right */}
      <header className="session-card__header">
        <div className="session-card__identity">
          <div className="session-card__logo">
            <ToolLogo tool={session.tool} size={20} />
          </div>
          <div className="session-card__titles">
            <div className="session-card__client-row">
              <span className="session-card__client">
                {session.toolDisplayName}
              </span>
              <span className="sep" aria-hidden="true">·</span>
              <h3 className="session-card__chat" title={session.chatName}>
                {session.chatName}
              </h3>
            </div>
            <div className="session-card__sub-row">
              <code className="session-card__model">{session.model}</code>
              {session.repoName && (
                <>
                  <span className="sep" aria-hidden="true">·</span>
                  <span className="session-card__repo">{session.repoName}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="session-card__right">
          {session.deltaSeconds !== 0 && session.status !== 'done' && (
            <span
              className={`delta-pill ${
                session.deltaSeconds > 0 ? 'delta-pill--up' : 'delta-pill--down'
              } tabular-nums`}
              title="Scope shift detected"
            >
              {session.deltaSeconds > 0
                ? `+${session.deltaSeconds}s`
                : `${session.deltaSeconds}s`}
            </span>
          )}

          {session.status === 'running' ? (
            <span className="status-pill status-pill--running">
              <span className="live-dot" aria-hidden="true" />
              <span>{statusLabel}</span>
            </span>
          ) : (
            <span className={`status-pill status-pill--${session.status}`}>
              {session.status === 'waiting' && <IconPause size={12} />}
              {session.status === 'done' && <IconCheck size={12} />}
              <span>{statusLabel}</span>
            </span>
          )}
          <span className="session-card__pct tabular-nums">{pct}%</span>
        </div>
      </header>

      {/* 2. Smooth glowing Arctic Ice segmented progress bar */}
      <XpProgressBar
        progressPct={session.progressPct}
        status={session.status}
        segments={20}
        label={`${session.toolDisplayName} ${session.chatName} progress`}
      />

      {/* 3. Reason on left, exact ETA + [low, high] range + wall-clock finish on right */}
      <footer className="session-card__footer tabular-nums">
        <span className="session-card__task" title={reasonText}>
          {reasonText}
        </span>

        {session.status === 'done' ? (
          <span className="session-card__timing">
            Done in <strong>{formatDuration(session.elapsedMs)}</strong>
          </span>
        ) : session.status === 'waiting' ? (
          <span className="session-card__timing text-waiting">
            Paused · waiting for reply
          </span>
        ) : isWarmingUp ? (
          <span className="session-card__timing">warming up...</span>
        ) : (
          <span className="session-card__timing">
            <strong>{formatSecondsShort(session.etaSeconds)}</strong>{' '}
            <span className="session-card__range">
              [{lowSec}s, {highSec}s]
            </span>
            {session.finishAtIso && (
              <>
                <span className="sep">·</span>
                {formatWallClock(session.finishAtIso)}
              </>
            )}
          </span>
        )}
      </footer>

      {/* 4. LinkHorizon-1 telemetry strip: remaining tokens, steps, est cost, live tok/s, mode */}
      {session.status !== 'done' && !isWarmingUp && (
        <div className="session-card__telemetry tabular-nums">
          <span className="telemetry-chip">
            ~{session.remainingTokens.toLocaleString()} tok left
          </span>
          <span className="telemetry-chip">
            {session.remainingSteps} {session.remainingSteps === 1 ? 'step' : 'steps'}
          </span>
          <span className="telemetry-chip">
            ${session.estCostUsd.toFixed(2)} est
          </span>
          {session.liveTokPerS > 0 && (
            <span className="telemetry-chip">
              {session.liveTokPerS.toFixed(0)} tok/s
            </span>
          )}
          <span className="telemetry-chip telemetry-chip--mode">
            mode: {session.etaMode}
          </span>
          {session.speedNote && (
            <span className="telemetry-chip">{session.speedNote}</span>
          )}
        </div>
      )}
    </article>
  );
}
