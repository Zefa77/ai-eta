import type { SessionStatus } from '../types';

interface XpProgressBarProps {
  progressPct: number;
  status: SessionStatus;
  segments?: number;
  label?: string;
}

/**
 * Smooth glowing dark-red segmented progress bar.
 * Inspired by Minecraft's XP bar, rendered cleanly with rounded pill segments
 * and localized leading-edge luminance (never blocky or pixelated).
 */
export function XpProgressBar({
  progressPct,
  status,
  segments = 20,
  label = 'Task progress',
}: XpProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, progressPct));
  const exactFilled = (clamped / 100) * segments;
  const fullSegments = Math.floor(exactFilled);
  const partialFill = exactFilled - fullSegments;

  return (
    <div
      className={`xp-bar xp-bar--${status}`}
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {Array.from({ length: segments }).map((_, idx) => {
        const isFull = idx < fullSegments;
        const isPartial = idx === fullSegments && partialFill > 0.05;
        const isLead =
          (isPartial || (idx === fullSegments - 1 && partialFill <= 0.05)) &&
          clamped > 0 &&
          clamped < 100;

        // Smooth luminance progression across filled segments
        const ratio = segments > 1 ? idx / (segments - 1) : 1;
        const fillWidth = isFull ? '100%' : isPartial ? `${Math.round(partialFill * 100)}%` : '0%';

        return (
          <div className="xp-bar__slot" key={idx}>
            <div
              className={`xp-bar__fill ${isLead ? 'xp-bar__fill--lead' : ''}`}
              style={{
                width: fillWidth,
                ['--seg-ratio' as string]: ratio.toFixed(2),
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
