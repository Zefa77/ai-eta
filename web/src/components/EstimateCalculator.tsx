import { useEffect, useState } from 'react';
import type { EstimateResponse, OptionsResponse, TaskSize, ToolId } from '../types';
import { formatDurationRange, formatWallClock, TOOL_NAMES } from '../utils/format';

const SIZES: Array<{ id: TaskSize; label: string; hint: string }> = [
  { id: 'quick', label: 'Quick', hint: '<2m' },
  { id: 'medium', label: 'Medium', hint: '2–10m' },
  { id: 'long', label: 'Long', hint: '10m+' },
];

export function EstimateCalculator({ refreshKey }: { refreshKey: number }) {
  const [options, setOptions] = useState<OptionsResponse>({
    tools: ['antigravity', 'codex', 'claude-code', 'gemini-cli', 'cursor'],
    models: [],
    repos: [],
  });
  const [tool, setTool] = useState<ToolId>('antigravity');
  const [model, setModel] = useState<string>('');
  const [repo, setRepo] = useState<string>('');
  const [size, setSize] = useState<TaskSize>('medium');
  const [estimate, setEstimate] = useState<EstimateResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/options')
      .then((r) => r.json())
      .then((data: OptionsResponse) => {
        if (active) setOptions(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ tool, size });
    if (model) params.set('model', model);
    if (repo) params.set('repo', repo);

    fetch(`/api/estimate?${params.toString()}`)
      .then((r) => r.json())
      .then((data: EstimateResponse) => {
        if (active) setEstimate(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [tool, model, repo, size, refreshKey]);

  const finishIso = estimate
    ? new Date(Date.now() + estimate.medianMs).toISOString()
    : null;

  return (
    <section className="panel">
      <div className="panel__header">
        <div>
          <h2 className="panel__title">How Long Will This Take?</h2>
          <p className="panel__desc">
            Pre-run estimate calibrated from your local session history
          </p>
        </div>
      </div>

      <div className="calc-grid">
        <label className="field">
          <span className="field__label">AI Tool</span>
          <select
            className="field__select"
            value={tool}
            onChange={(e) => setTool(e.target.value as ToolId)}
          >
            {options.tools.map((t) => (
              <option key={t} value={t}>
                {TOOL_NAMES[t]}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span className="field__label">Model</span>
          <select
            className="field__select"
            value={model}
            onChange={(e) => setModel(e.target.value)}
          >
            <option value="">Any model</option>
            {options.models.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span className="field__label">Repository</span>
          <select
            className="field__select"
            value={repo}
            onChange={(e) => setRepo(e.target.value)}
          >
            <option value="">Any repo</option>
            {options.repos.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="size-pills" role="group" aria-label="Task size">
        {SIZES.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`pill-btn ${size === s.id ? 'pill-btn--active' : ''}`}
            onClick={() => setSize(s.id)}
          >
            <span>{s.label}</span>
            <span className="pill-btn__hint">{s.hint}</span>
          </button>
        ))}
      </div>

      {estimate && (
        <div className="calc-result tabular-nums">
          <div className="calc-result__primary">
            <span className="calc-result__range">
              {formatDurationRange(estimate.p25Ms, estimate.p75Ms)}
            </span>
            <span className="calc-result__finish">
              If started now, done around <strong>{formatWallClock(finishIso)}</strong>
            </span>
          </div>
          <div className="calc-result__meta">
            <span>
              {estimate.sampleCount > 0
                ? `Based on ${estimate.sampleCount} local run${estimate.sampleCount === 1 ? '' : 's'} (${estimate.source})`
                : 'Using baseline defaults (no matching runs yet)'}
            </span>
            <span className="sep">•</span>
            <span>{estimate.confidence} confidence</span>
          </div>
        </div>
      )}
    </section>
  );
}
