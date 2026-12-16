import { useState } from 'react';
import type { AccuracyStats, ToolId, XpSummary } from '../types';
import { TOOL_NAMES } from '../utils/format';
import { IconDownload } from './Icons';
import { XpProgressBar } from './XpProgressBar';

interface XpStatsCardProps {
  xp: XpSummary;
  accuracy7d: AccuracyStats;
  detectedTools: ToolId[];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function exportStatsPng(
  xp: XpSummary,
  accuracy7d: AccuracyStats,
  detectedTools: ToolId[]
): void {
  const width = 1200;
  const height = 630;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Midnight obsidian base
  ctx.fillStyle = '#05070b';
  ctx.fillRect(0, 0, width, height);

  // Subtle top-right Arctic Ice atmospheric wash
  const glow = ctx.createRadialGradient(1040, 110, 20, 1040, 110, 480);
  glow.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
  glow.addColorStop(1, 'rgba(5, 7, 11, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Outer card frame
  drawRoundedRect(ctx, 48, 48, width - 96, height - 96, 24);
  ctx.fillStyle = '#0b0f17';
  ctx.fill();
  ctx.strokeStyle = 'rgba(186, 220, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Brand title
  ctx.fillStyle = '#7dd3fc';
  ctx.font = '700 28px "Space Grotesk", Inter, system-ui, sans-serif';
  ctx.fillText('LYNXPACE', 96, 120);

  ctx.fillStyle = '#98a9be';
  ctx.font = '500 20px Inter, system-ui, sans-serif';
  ctx.fillText('Local AI Coding Flight Telemetry', 268, 120);

  // Level headline
  ctx.fillStyle = '#f3f7fc';
  ctx.font = '700 58px "Space Grotesk", Inter, system-ui, sans-serif';
  ctx.fillText(`Level ${xp.level}  ·  ${xp.levelTitle}`, 96, 212);

  // Smooth glowing Arctic Ice segmented XP bar
  const segments = 20;
  const barX = 96;
  const barY = 252;
  const barW = width - 192;
  const gap = 8;
  const segW = (barW - gap * (segments - 1)) / segments;
  const filledCount = Math.round((xp.levelProgressPct / 100) * segments);

  for (let i = 0; i < segments; i++) {
    const sx = barX + i * (segW + gap);
    drawRoundedRect(ctx, sx, barY, segW, 18, 9);
    if (i < filledCount) {
      const ratio = i / Math.max(1, filledCount - 1);
      ctx.fillStyle =
        ratio > 0.78 ? '#7dd3fc' : ratio > 0.35 ? '#38bdf8' : '#0c4a6e';
      ctx.fill();
    } else {
      ctx.fillStyle = '#111723';
      ctx.fill();
    }
  }

  ctx.fillStyle = '#98a9be';
  ctx.font = '500 20px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(
    `${xp.totalXp.toLocaleString()} XP total   •   ${xp.currentLevelXp}/${xp.nextLevelXp} XP to Lv.${xp.level + 1}`,
    96,
    310
  );

  // 3 key stat columns
  const stats = [
    { label: 'AI HOURS TRACKED', value: `${xp.totalHours}h` },
    { label: 'COMPLETED RUNS', value: `${xp.completedRuns}` },
    {
      label: '7-DAY ETA ACCURACY',
      value: accuracy7d.accuracyPct !== null ? `${accuracy7d.accuracyPct}%` : 'Calibrating',
    },
  ];

  stats.forEach((st, idx) => {
    const colX = 96 + idx * 340;
    ctx.fillStyle = '#64748b';
    ctx.font = '600 15px Inter, system-ui, sans-serif';
    ctx.fillText(st.label, colX, 396);
    ctx.fillStyle = '#f3f7fc';
    ctx.font = '700 44px "Space Grotesk", Inter, system-ui, sans-serif';
    ctx.fillText(st.value, colX, 452);
  });

  // Footer tools list
  const toolsText =
    detectedTools.length > 0
      ? detectedTools.map((t) => TOOL_NAMES[t]).join('  ·  ')
      : 'Antigravity · Codex CLI · Claude Code · Gemini CLI · Cursor';
  ctx.fillStyle = '#98a9be';
  ctx.font = '500 18px Inter, system-ui, sans-serif';
  ctx.fillText(`Tracked locally: ${toolsText}`, 96, 536);

  const link = document.createElement('a');
  link.download = `lynxpace-level-${xp.level}-stats.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function XpStatsCard({
  xp,
  accuracy7d,
  detectedTools,
}: XpStatsCardProps) {
  const [exported, setExported] = useState(false);

  const handleExport = () => {
    exportStatsPng(xp, accuracy7d, detectedTools);
    setExported(true);
    setTimeout(() => setExported(false), 2500);
  };

  return (
    <section className="panel">
      <div className="panel__header panel__header--wrap">
        <div>
          <h2 className="panel__title">
            Level {xp.level} · {xp.levelTitle}
          </h2>
          <p className="panel__desc tabular-nums">
            {xp.totalXp.toLocaleString()} XP earned across {xp.totalHours}h of active AI runs ({xp.completedRuns} completed)
          </p>
        </div>

        <button
          type="button"
          className="action-btn"
          onClick={handleExport}
        >
          <IconDownload size={15} />
          <span>{exported ? 'PNG Saved' : 'Export PNG Card'}</span>
        </button>
      </div>

      <div className="xp-stats-row tabular-nums">
        <div className="xp-stat">
          <span className="xp-stat__label">AI hours</span>
          <strong className="xp-stat__value">{xp.totalHours}h</strong>
        </div>
        <div className="xp-stat">
          <span className="xp-stat__label">Completed runs</span>
          <strong className="xp-stat__value">{xp.completedRuns}</strong>
        </div>
        <div className="xp-stat">
          <span className="xp-stat__label">7d accuracy</span>
          <strong className="xp-stat__value">
            {accuracy7d.accuracyPct !== null ? `${accuracy7d.accuracyPct}%` : '—'}
          </strong>
        </div>
      </div>

      <div className="xp-card-bar">
        <XpProgressBar
          progressPct={xp.levelProgressPct}
          status="running"
          segments={20}
          label={`Level ${xp.level} XP progress`}
        />
        <div className="xp-card-bar__meta tabular-nums">
          <span>
            {xp.currentLevelXp.toLocaleString()} / {xp.nextLevelXp.toLocaleString()} XP to Level {xp.level + 1}
          </span>
          <span>
            {accuracy7d.accuracyPct !== null
              ? `${accuracy7d.accuracyPct}% accurate this week`
              : 'Calibrating weekly accuracy'}
          </span>
        </div>
      </div>
    </section>
  );
}
