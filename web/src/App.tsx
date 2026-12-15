import { useEffect, useState } from 'react';
import { AllDoneByHeader } from './components/AllDoneByHeader';
import { EstimateCalculator } from './components/EstimateCalculator';
import { IconVolumeOff, IconVolumeOn } from './components/Icons';
import { PhaseBreakdown } from './components/PhaseBreakdown';
import { SessionCard } from './components/SessionCard';
import { SpeedLeaderboard } from './components/SpeedLeaderboard';
import { ToolLogo } from './components/ToolLogo';
import { XpStatsCard } from './components/XpStatsCard';
import { useDashboardSocket } from './hooks/useDashboardSocket';
import type { ToolId } from './types';

const ALL_TOOL_IDS: ToolId[] = [
  'antigravity',
  'codex',
  'claude-code',
  'gemini-cli',
  'cursor',
];

export function App() {
  const { snapshot, connected, toggleMute } = useDashboardSocket();
  const [activeTab, setActiveTab] = useState<'live' | 'analytics'>('live');

  // Keyboard shortcut: 'm' toggles mute chime (when not typing in a form control)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'm' || e.key === 'M') {
        void toggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleMute]);

  const completedCount = snapshot?.xp.completedRuns ?? 0;

  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar__brand">
          <span className="brand-mark" aria-hidden="true" />
          <h1 className="brand-title">ai-eta</h1>
          {snapshot?.mode === 'demo' && (
            <span className="mode-pill mode-pill--demo">Demo Replay</span>
          )}
          {snapshot?.mode === 'live' && (
            <span className="mode-pill mode-pill--live">
              <span className={`conn-dot ${connected ? 'conn-dot--on' : ''}`} />
              Local Live
            </span>
          )}
        </div>

        <nav className="topbar__nav" aria-label="Dashboard sections">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'live' ? 'nav-tab--active' : ''}`}
            onClick={() => setActiveTab('live')}
          >
            Flight Deck
            {snapshot && snapshot.sessions.length > 0 && (
              <span className="nav-tab__count tabular-nums">
                {snapshot.sessions.length}
              </span>
            )}
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'analytics' ? 'nav-tab--active' : ''}`}
            onClick={() => setActiveTab('analytics')}
          >
            Speed &amp; Calibration
          </button>
        </nav>

        <div className="topbar__actions">
          {snapshot?.accuracy7d.accuracyPct !== null && snapshot && (
            <span className="accuracy-chip tabular-nums">
              {snapshot.accuracy7d.accuracyPct}% accurate (7d)
            </span>
          )}
          <button
            type="button"
            className={`icon-btn ${snapshot?.muted ? 'icon-btn--muted' : ''}`}
            onClick={() => void toggleMute()}
            aria-label={snapshot?.muted ? 'Unmute completion chime' : 'Mute completion chime'}
            title={snapshot?.muted ? 'Chime muted (press M)' : 'Chime enabled (press M)'}
          >
            {snapshot?.muted ? <IconVolumeOff size={16} /> : <IconVolumeOn size={16} />}
            <span>{snapshot?.muted ? 'Muted' : 'Chime'}</span>
          </button>
        </div>
      </header>

      <main className="main">
        {!snapshot ? (
          <div className="skeleton-stack" aria-busy="true">
            <div className="skeleton-card" />
            <div className="skeleton-card" />
          </div>
        ) : activeTab === 'live' ? (
          <div className="view-stack">
            {snapshot.activeCount >= 2 && snapshot.allDoneByIso && (
              <AllDoneByHeader
                allDoneByIso={snapshot.allDoneByIso}
                activeCount={snapshot.activeCount}
                waitingCount={snapshot.waitingCount}
              />
            )}

            <section aria-label="Active AI coding sessions">
              {snapshot.sessions.length === 0 ? (
                <div className="empty-deck">
                  <div className="empty-deck__logos">
                    {ALL_TOOL_IDS.map((t) => (
                      <span key={t} className="empty-deck__logo-pill">
                        <ToolLogo tool={t} size={18} />
                      </span>
                    ))}
                  </div>
                  <h2 className="empty-deck__title">Watching local AI coding sessions</h2>
                  <p className="empty-deck__body">
                    Start a prompt in Antigravity, Codex CLI, Claude Code, Gemini CLI, or Cursor.
                    Sessions appear here automatically with live ETA ranges and wall-clock finish times.
                  </p>
                  <p className="empty-deck__hint">
                    Want to preview all 5 agents right away? Run <code>npx ai-eta --demo</code>
                  </p>
                </div>
              ) : (
                <div className="session-list">
                  {snapshot.sessions.map((s) => (
                    <SessionCard key={`${s.tool}:${s.sessionId}`} session={s} />
                  ))}
                </div>
              )}
            </section>

            <div className="split-grid">
              <EstimateCalculator refreshKey={completedCount} />
              <XpStatsCard
                xp={snapshot.xp}
                accuracy7d={snapshot.accuracy7d}
                detectedTools={snapshot.detectedTools}
              />
            </div>

            <PhaseBreakdown
              sessions={snapshot.sessions}
              recentRuns={snapshot.recentRuns}
            />
          </div>
        ) : (
          <div className="view-stack">
            <SpeedLeaderboard refreshKey={completedCount} />
            <div className="split-grid">
              <EstimateCalculator refreshKey={completedCount} />
              <XpStatsCard
                xp={snapshot.xp}
                accuracy7d={snapshot.accuracy7d}
                detectedTools={snapshot.detectedTools}
              />
            </div>
            <PhaseBreakdown
              sessions={snapshot.sessions}
              recentRuns={snapshot.recentRuns}
            />
          </div>
        )}
      </main>

      <footer className="site-footer">
        <span>100% local · Zero API keys · Read-only transcript watcher</span>
        <span className="tabular-nums">
          {snapshot ? `${snapshot.detectedTools.length}/5 tools detected` : ''}
        </span>
      </footer>
    </div>
  );
}
