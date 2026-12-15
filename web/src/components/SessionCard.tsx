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
  const stepBadge =
    session.stepsCompleted !== null && session.stepsTotal !== null
      ? `Step ${session.stepsCompleted}/${session.stepsTotal}`
      : null;

  return (
    <article className={`session-card session-card--${session.status}`}>
      {/* 1. Top row: Client logo + client name + chat name + model + status */}
      <header className="session-card__header">
        <div className="session-card__identity">
          <div className="session-card__logo">
            <ToolLogo tool={session.tool} size={22} />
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

        <div className={`status-pill status-pill--${session.status}`}>
          {session.status === 'waiting' && <IconPause size={12} />}
          {session.status === 'done' && <IconCheck size={12} />}
          {session.status === 'running' && <span className="live-dot" aria-hidden="true" />}
          {session.status === 'overrunning' && <span className="live-dot live-dot--overrun" aria-hidden="true" />}
          <span>
            {session.status === 'running'
              ? 'Live'
              : session.status === 'waiting'
                ? 'Waiting'
                : session.status === 'overrunning'
                  ? `Overrunning (+${Math.max(1, Math.round(session.overrunMs / 60_000))}m)`
                  : 'Completed'}
          </span>
        </div>
      </header>

      {/* 2. Current task being executed + % done */}
      <div className="session-card__task-row">
        <div className="session-card__task-left">
          <span className="phase-tag">{session.currentPhase}</span>
          <span className="session-card__task" title={session.currentTask}>
            {session.currentTask}
          </span>
          {stepBadge && <span className="step-pill tabular-nums">{stepBadge}</span>}
        </div>
        <div className="session-card__pct tabular-nums">{pct}%</div>
      </div>

      {/* 3. Smooth glowing dark-red segmented progress bar */}
      <XpProgressBar
        progressPct={session.progressPct}
        status={session.status}
        segments={20}
        label={`${session.toolDisplayName} ${session.chatName} progress`}
      />

      {/* 4. Time estimate & elapsed time */}
      <footer className="session-card__footer tabular-nums">
        {session.status === 'done' ? (
          <div className="session-card__timing">
            <span>Completed in <strong>{formatDuration(session.elapsedMs)}</strong></span>
            <span className="sep">•</span>
            <span>Finished {formatWallClock(session.finishAtIso)}</span>
          </div>
        ) : session.status === 'waiting' ? (
          <div className="session-card__timing">
            <span className="text-waiting">Timer paused until you reply</span>
            <span className="sep">•</span>
            <span>Elapsed {formatDuration(session.elapsedMs)}</span>
          </div>
        ) : session.status === 'overrunning' ? (
          <div className="session-card__timing">
            <span>
              Est. <strong>{formatDurationRange(session.etaMinMs, session.etaMaxMs)}</strong> left
            </span>
            <span className="sep">•</span>
            <span>Elapsed {formatDuration(session.elapsedMs)}</span>
          </div>
        ) : (
          <div className="session-card__timing">
            <span>
              Est. <strong>{formatDurationRange(session.etaMinMs, session.etaMaxMs)}</strong> left
            </span>
            <span className="sep">•</span>
            <span>
              Done around <strong>{formatWallClock(session.finishAtIso)}</strong>
            </span>
            <span className="sep">•</span>
            <span>Elapsed {formatDuration(session.elapsedMs)}</span>
          </div>
        )}

        <span className="session-card__confidence">
          {session.confidence} confidence
        </span>
      </footer>
    </article>
  );
}
