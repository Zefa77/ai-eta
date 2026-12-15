import { IconClock } from './Icons';
import { formatWallClock } from '../utils/format';

interface AllDoneByHeaderProps {
  allDoneByIso: string;
  activeCount: number;
  waitingCount: number;
}

export function AllDoneByHeader({
  allDoneByIso,
  activeCount,
  waitingCount,
}: AllDoneByHeaderProps) {
  return (
    <section className="all-done-banner" aria-live="polite">
      <div className="all-done-banner__left">
        <span className="all-done-banner__pulse" aria-hidden="true" />
        <IconClock size={16} />
        <span className="all-done-banner__label">All agents done around</span>
        <strong className="all-done-banner__time tabular-nums">
          {formatWallClock(allDoneByIso)}
        </strong>
      </div>
      <div className="all-done-banner__meta tabular-nums">
        <span>{activeCount} active</span>
        {waitingCount > 0 && (
          <>
            <span className="sep">•</span>
            <span className="text-waiting">{waitingCount} waiting for input</span>
          </>
        )}
      </div>
    </section>
  );
}
