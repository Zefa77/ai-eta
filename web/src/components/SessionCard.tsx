import type { ActiveSessionView } from '../types';
import {
  formatDuration,
  formatDurationRange,
  formatWallClock,
} from '../utils/format';
import { IconCheck, IconPause } from './Icons';
import { ToolLogo } from './ToolLogo';
import { XpProgressBar } from './XpProgressBar';

interface SessionCardProps {
  session: ActiveSessionView;
}

export function SessionCard({ session }: SessionCardProps) {
  const pct = Math.round(session.progressPct);

  return (
    <article className={`session-card session-card--${session.status}`}>
      {/* 1. Top row: Logo + Tool & Chat + Model on left, clean Status + % on right */}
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
          {session.status === 'running' ? (
            <span className="status-pill status-pill--running">
              <span className="live-dot" aria-hidden="true" />
              <span>{session.currentPhase}</span>
            </span>
          ) : (
            <span className={`status-pill status-pill--${session.status}`}>
              {session.status === 'waiting' && <IconPause size={12} />}
              {session.status === 'done' && <IconCheck size={12} />}
              <span>
                {session.status === 'waiting'
                  ? 'Waiting'
                  : session.status === 'overrunning'
                    ? `+${Math.max(1, Math.round(session.overrunMs / 60_000))}m over`
                    : 'Done'}
              </span>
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

      {/* 3. Plain-English current task on left, honest ETA + wall-clock finish on right */}
      <footer className="session-card__footer tabular-nums">
        <span className="session-card__task" title={session.currentTask}>
          {session.currentTask}
        </span>

        {session.status === 'done' ? (
          <span className="session-card__timing">
            Done in <strong>{formatDuration(session.elapsedMs)}</strong>
          </span>
        ) : session.status === 'waiting' ? (
          <span className="session-card__timing text-waiting">
            Paused · waiting for reply
          </span>
        ) : (
          <span className="session-card__timing">
            <strong>{formatDurationRange(session.etaMinMs, session.etaMaxMs)}</strong> left
            <span className="sep">·</span>
            {formatWallClock(session.finishAtIso)}
          </span>
        )}
      </footer>
    </article>
  );
}
