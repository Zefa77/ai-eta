import { useEffect, useState } from 'react';
import { EstimateCalculator } from './components/EstimateCalculator';
import { IconVolumeOff, IconVolumeOn } from './components/Icons';
import { PhaseBreakdown } from './components/PhaseBreakdown';
import { SessionCard } from './components/SessionCard';
import { SpeedLeaderboard } from './components/SpeedLeaderboard';
import { ToolLogo } from './components/ToolLogo';
import { XpStatsCard } from './components/XpStatsCard';
import { useDashboardSocket } from './hooks/useDashboardSocket';
import type { ToolId } from './types';
import { formatWallClock } from './utils/format';

const ALL_TOOL_IDS: ToolId[] = [
  'antigravity',
  'codex',
  'claude-code',
  'gemini-cli',
  'cursor',
];

type TabId = 'live' | 'estimate' | 'analytics';

export function App() {
  const { snapshot, connected, toggleMute } = useDashboardSocket();
  const [activeTab, setActiveTab] = useState<TabId>('live');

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

  // Determine the single clearest headline ETA for the Live screen
  const heroTimeIso =
    snapshot && snapshot.activeCount >= 2
      ? snapshot.allDoneByIso
      : snapshot?.sessions.find((s) => s.finishAtIso)?.finishAtIso ?? null;

  return (
    <div className="app-viewport">
      {/* Foxback-inspired ambient backdrop with subtle Lynxpace mascot watermark */}
      <div className="backdrop-stage" aria-hidden="true">
        <div className="backdrop-stage__glow" />
        <img
          src="/logo-transparent.png"
          alt=""
          className="backdrop-stage__watermark"
        />
        <div className="backdrop-stage__vignette" />
      </div>

      <div className="shell">
        <header className="topbar">
          <div className="topbar__brand">
            <span className="brand-emblem">
              <img
                src="/logo-transparent.png"
                alt="Lynxpace mascot"
                className="brand-logo"
                width={26}
                height={26}
              />
            </span>
            <h1 className="brand-wordmark">
              <span className="brand-wordmark__main">LYNX</span>
              <span className="brand-wordmark__accent">PACE</span>
            </h1>
            {snapshot?.mode === 'demo' && (
              <span className="mode-pill mode-pill--demo">Demo</span>
            )}
            {snapshot?.mode === 'live' && (
              <span className="mode-pill mode-pill--live">
                <span className={`conn-dot ${connected ? 'conn-dot--on' : ''}`} />
                Live
              </span>
            )}
          </div>

          <nav className="topbar__nav" aria-label="Dashboard sections">
            <button
              type="button"
              className={`nav-tab ${activeTab === 'live' ? 'nav-tab--active' : ''}`}
              onClick={() => setActiveTab('live')}
            >
              Now
              {snapshot && snapshot.sessions.length > 0 && (
                <span className="nav-tab__count tabular-nums">
                  {snapshot.sessions.length}
                </span>
              )}
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'estimate' ? 'nav-tab--active' : ''}`}
              onClick={() => setActiveTab('estimate')}
            >
              Estimate
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'analytics' ? 'nav-tab--active' : ''}`}
              onClick={() => setActiveTab('analytics')}
            >
              Speed &amp; XP
            </button>
          </nav>

          <div className="topbar__actions">
            <button
              type="button"
              className={`icon-btn ${snapshot?.muted ? 'icon-btn--muted' : ''}`}
              onClick={() => void toggleMute()}
              aria-label={snapshot?.muted ? 'Unmute completion chime' : 'Mute completion chime'}
              title={snapshot?.muted ? 'Chime muted (press M)' : 'Chime enabled (press M)'}
            >
              {snapshot?.muted ? <IconVolumeOff size={15} /> : <IconVolumeOn size={15} />}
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
              {heroTimeIso && snapshot.sessions.length > 0 && (
                <section className="hero-strip" aria-live="polite">
                  <div className="hero-strip__main">
                    <span className="hero-strip__pulse" aria-hidden="true" />
                    <span className="hero-strip__label">
                      {snapshot.activeCount >= 2 ? 'All agents done around' : 'Done around'}
                    </span>
                    <strong className="hero-strip__time tabular-nums">
                      {formatWallClock(heroTimeIso)}
                    </strong>
                  </div>
                  <div className="hero-strip__meta tabular-nums">
                    <span className="hero-strip__stat">
                      <strong>{snapshot.activeCount}</strong> running
                    </span>
                    {snapshot.waitingCount > 0 && (
                      <>
                        <span className="sep">·</span>
                        <span className="hero-strip__stat text-waiting">
                          <strong>{snapshot.waitingCount}</strong> waiting
                        </span>
                      </>
                    )}
                    {snapshot.accuracy7d.accuracyPct !== null && (
                      <>
                        <span className="sep">·</span>
                        <span className="hero-strip__stat">
                          <strong>{snapshot.accuracy7d.accuracyPct}%</strong> 7d accuracy
                        </span>
                      </>
                    )}
                  </div>
                </section>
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
                    <h2 className="empty-deck__title">No AI agents running right now</h2>
                    <p className="empty-deck__body">
                      Start a prompt in Antigravity, Codex CLI, Claude Code, Gemini CLI, or Cursor and it will appear here automatically.
                    </p>
                    <p className="empty-deck__hint">
                      Preview with <code>npx lynxpace --demo --open</code>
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
            </div>
          ) : activeTab === 'estimate' ? (
            <div className="view-stack view-stack--narrow">
              <EstimateCalculator refreshKey={completedCount} />
            </div>
          ) : (
            <div className="view-stack">
              <XpStatsCard
                xp={snapshot.xp}
                accuracy7d={snapshot.accuracy7d}
                detectedTools={snapshot.detectedTools}
              />
              <SpeedLeaderboard refreshKey={completedCount} />
              <PhaseBreakdown
                sessions={snapshot.sessions}
                recentRuns={snapshot.recentRuns}
              />
            </div>
          )}
        </main>

        <footer className="site-footer">
          <span>100% local · Read-only · Zero API keys</span>
          <span className="tabular-nums">
            {snapshot ? `Lv.${snapshot.xp.level} · ${snapshot.xp.totalHours}h tracked` : ''}
          </span>
        </footer>
      </div>
    </div>
  );
}
