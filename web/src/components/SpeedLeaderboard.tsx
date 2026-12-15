import { useEffect, useState } from 'react';
import type { LeaderboardRow, TaskSize } from '../types';
import { formatDuration } from '../utils/format';
import { ToolLogo } from './ToolLogo';

const FILTERS: Array<{ id: TaskSize | 'all'; label: string }> = [
  { id: 'all', label: 'All sizes' },
  { id: 'quick', label: 'Quick' },
  { id: 'medium', label: 'Medium' },
  { id: 'long', label: 'Long' },
];

export function SpeedLeaderboard({ refreshKey }: { refreshKey: number }) {
  const [filter, setFilter] = useState<TaskSize | 'all'>('all');
  const [rows, setRows] = useState<LeaderboardRow[]>([]);

  useEffect(() => {
    let active = true;
    const qs = filter === 'all' ? '' : `?size=${filter}`;
    fetch(`/api/leaderboard${qs}`)
      .then((r) => r.json())
      .then((data: LeaderboardRow[]) => {
        if (active) setRows(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [filter, refreshKey]);

  return (
    <section className="panel">
      <div className="panel__header panel__header--wrap">
        <div>
          <h2 className="panel__title">Tool × Model Speed Leaderboard</h2>
          <p className="panel__desc">
            Sorted fastest to slowest by median active duration on your machine
          </p>
        </div>

        <div className="filter-group" role="group" aria-label="Filter leaderboard by task size">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`pill-btn pill-btn--sm ${filter === f.id ? 'pill-btn--active' : ''}`}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="empty-inline">
          No completed runs in this bucket yet.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table tabular-nums">
            <thead>
              <tr>
                <th>Tool &amp; Model</th>
                <th className="num">Runs</th>
                <th className="num">Median</th>
                <th className="num">Pace</th>
                <th className="num">ETA Accuracy</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => (
                <tr key={`${row.tool}-${row.model}`}>
                  <td>
                    <div className="table-tool">
                      <span className="rank-num">{idx + 1}</span>
                      <ToolLogo tool={row.tool} size={18} />
                      <div className="table-tool__text">
                        <span className="table-tool__name">{row.toolDisplayName}</span>
                        <code className="table-tool__model">{row.model}</code>
                      </div>
                    </div>
                  </td>
                  <td className="num">{row.runs}</td>
                  <td className="num">
                    <strong>{formatDuration(row.medianDurationMs)}</strong>
                  </td>
                  <td className="num">
                    {row.secPerToolCall > 0 ? `${row.secPerToolCall}s / call` : '—'}
                  </td>
                  <td className="num">
                    {row.accuracyPct !== null ? `${row.accuracyPct}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
