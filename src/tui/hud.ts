import {
  getModelStatuses,
  installAllModels,
  installModel,
  loadModelConfig,
  setActiveModel,
  type ActiveModelSetting,
  type ModelTierId,
} from '../models/manager.js';
import type { DashboardSnapshot } from '../types.js';
import { renderHudFrame, type TuiTab, type TuiViewState } from './renderer.js';

const TABS: readonly TuiTab[] = ['live', 'history', 'models'];

export interface TerminalHudOptions {
  dashboardUrl: string;
  activeEtaMode: string;
  onToggleMute: () => void;
  onOpenWeb: () => void;
  onSwitchModel?: (setting: ActiveModelSetting) => Promise<string> | string;
  onQuit: () => void;
}

export class TerminalHud {
  private readonly dashboardUrl: string;
  private readonly onToggleMute: () => void;
  private readonly onOpenWeb: () => void;
  private readonly onSwitchModel?: (setting: ActiveModelSetting) => Promise<string> | string;
  private readonly onQuit: () => void;

  private started = false;
  private lastLineCount = 0;
  private lastFrame = '';
  private lastSnapshot: DashboardSnapshot | null = null;

  private uiState: TuiViewState;

  constructor(opts: TerminalHudOptions) {
    this.dashboardUrl = opts.dashboardUrl;
    this.onToggleMute = opts.onToggleMute;
    this.onOpenWeb = opts.onOpenWeb;
    this.onSwitchModel = opts.onSwitchModel;
    this.onQuit = opts.onQuit;

    const cfg = loadModelConfig();
    this.uiState = {
      activeTab: 'live',
      selectedSessionIdx: 0,
      inspectSession: false,
      selectedHistoryIdx: 0,
      selectedModelIdx: 0,
      models: getModelStatuses(),
      activeModelSetting: cfg.activeModel,
      activeEtaMode: opts.activeEtaMode,
      modelBusy: false,
      statusBanner: null,
    };
  }

  setActiveEtaMode(mode: string): void {
    this.uiState.activeEtaMode = mode;
    this.refreshModels();
    this.rerender();
  }

  start(): void {
    if (this.started || !process.stdout.isTTY) return;
    this.started = true;
    // Enter alternate screen buffer, clear screen, hide cursor
    process.stdout.write('\x1b[?1049h\x1b[2J\x1b[H\x1b[?25l');
    process.stdout.on('resize', this.handleResize);

    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true);
      process.stdin.resume();
      process.stdin.setEncoding('utf8');
      process.stdin.on('data', this.handleKey);
    }
  }

  render(snapshot: DashboardSnapshot): void {
    this.lastSnapshot = snapshot;
    this.clampSelections(snapshot);

    if (!process.stdout.isTTY) {
      return;
    }

    const rawCols = process.stdout.columns || 104;
    const rawRows = process.stdout.rows || 28;
    // On Windows (PowerShell conhost + Windows Terminal), leaving 1 col & 1 row margin
    // prevents writing into the bottom-right cell which can force a vertical scroll jump.
    const cols = process.platform === 'win32' ? Math.max(58, rawCols - 1) : rawCols;
    const rows = process.platform === 'win32' ? Math.max(12, rawRows - 1) : rawRows;
    const frame = renderHudFrame(snapshot, cols, this.dashboardUrl, rows, this.uiState);
    if (frame === this.lastFrame) {
      return;
    }
    this.lastFrame = frame;

    // Clamp to viewport height and position every row explicitly with CSI row;1H.
    // Disable auto-wrap (\x1b[?7l) during paint + avoid '\n' between/after rows so writing
    // full-width lines can NEVER trigger scrolling/shaking.
    const frameLines = frame.split('\n').slice(0, rows);
    let output = '\x1b[?2026h\x1b[?25l\x1b[?7l';
    for (let i = 0; i < frameLines.length; i++) {
      output += `\x1b[${i + 1};1H${frameLines[i]}\x1b[K`;
    }
    if (frameLines.length < this.lastLineCount) {
      for (let i = frameLines.length; i < Math.min(this.lastLineCount, rows); i++) {
        output += `\x1b[${i + 1};1H\x1b[2K`;
      }
    }
    output += '\x1b[?7h\x1b[?2026l';
    this.lastLineCount = frameLines.length;
    process.stdout.write(output);
  }

  stop(): void {
    if (!this.started) return;
    this.started = false;
    process.stdout.off('resize', this.handleResize);

    if (process.stdin.isTTY) {
      process.stdin.off('data', this.handleKey);
      try {
        process.stdin.setRawMode(false);
      } catch {
        // Ignore raw mode restore errors
      }
      process.stdin.pause();
    }
    if (process.stdout.isTTY) {
      // Restore auto-wrap, cursor, and leave alternate screen buffer cleanly
      process.stdout.write('\x1b[?7h\x1b[?25h\x1b[?1049l');
    }
  }

  private rerender(): void {
    if (this.lastSnapshot) {
      this.render(this.lastSnapshot);
    }
  }

  private refreshModels(): void {
    const cfg = loadModelConfig();
    this.uiState.models = getModelStatuses();
    this.uiState.activeModelSetting = cfg.activeModel;
  }

  private clampSelections(snapshot: DashboardSnapshot): void {
    if (snapshot.sessions.length === 0) {
      this.uiState.selectedSessionIdx = 0;
      this.uiState.inspectSession = false;
    } else if (this.uiState.selectedSessionIdx >= snapshot.sessions.length) {
      this.uiState.selectedSessionIdx = snapshot.sessions.length - 1;
    }

    if (snapshot.recentRuns.length === 0) {
      this.uiState.selectedHistoryIdx = 0;
    } else if (this.uiState.selectedHistoryIdx >= snapshot.recentRuns.length) {
      this.uiState.selectedHistoryIdx = snapshot.recentRuns.length - 1;
    }

    const maxModelIdx = this.uiState.models.length; // +1 for local-sqlite
    if (this.uiState.selectedModelIdx > maxModelIdx) {
      this.uiState.selectedModelIdx = maxModelIdx;
    }
  }

  private readonly handleResize = (): void => {
    this.lastLineCount = 0;
    this.lastFrame = '';
    if (process.stdout.isTTY) {
      process.stdout.write('\x1b[2J\x1b[H');
    }
    this.rerender();
  };

  private switchTab(tab: TuiTab): void {
    this.uiState.activeTab = tab;
    if (tab === 'models') {
      this.refreshModels();
    }
    this.rerender();
  }

  private moveSelection(delta: number): void {
    if (this.uiState.activeTab === 'live') {
      const count = this.lastSnapshot?.sessions.length ?? 0;
      if (count > 0) {
        this.uiState.selectedSessionIdx = (this.uiState.selectedSessionIdx + delta + count) % count;
      }
    } else if (this.uiState.activeTab === 'history') {
      const count = this.lastSnapshot?.recentRuns.length ?? 0;
      if (count > 0) {
        this.uiState.selectedHistoryIdx = (this.uiState.selectedHistoryIdx + delta + count) % count;
      }
    } else if (this.uiState.activeTab === 'models') {
      const count = this.uiState.models.length + 1; // models + local-sqlite
      this.uiState.selectedModelIdx = (this.uiState.selectedModelIdx + delta + count) % count;
    }
    this.rerender();
  }

  private async activateSelectedModel(): Promise<void> {
    if (this.uiState.modelBusy) return;
    const idx = this.uiState.selectedModelIdx;

    // Last item = install all 3 lynxhorizon-1 models (lite + flash + pro)
    if (idx >= this.uiState.models.length) {
      this.uiState.modelBusy = true;
      this.uiState.statusBanner = 'Starting download of all 3 lynxhorizon-1 models (~4.0 GB total)...';
      this.rerender();

      try {
        const result = await installAllModels({
          onProgress: (msg) => {
            this.uiState.statusBanner = msg;
            this.rerender();
          },
        });
        this.refreshModels();
        if (result.ok && this.onSwitchModel) {
          const nextMode = await this.onSwitchModel('lite');
          this.uiState.activeEtaMode = nextMode;
        }
        this.uiState.statusBanner = result.message;
      } catch (err) {
        this.uiState.statusBanner = `Install failed: ${err instanceof Error ? err.message : String(err)}`;
      } finally {
        this.uiState.modelBusy = false;
        this.rerender();
      }
      return;
    }

    const selected = this.uiState.models[idx];
    if (selected.installed) {
      setActiveModel(selected.id as ModelTierId);
      this.refreshModels();
      if (this.onSwitchModel) {
        const nextMode = await this.onSwitchModel(selected.id as ModelTierId);
        this.uiState.activeEtaMode = nextMode;
      }
      this.uiState.statusBanner = `Switched active model to ${selected.displayName}.`;
      this.rerender();
      return;
    }

    this.uiState.modelBusy = true;
    this.uiState.statusBanner = `Starting setup for ${selected.displayName}...`;
    this.rerender();

    try {
      const result = await installModel(selected.id as ModelTierId, {
        onProgress: (msg) => {
          this.uiState.statusBanner = msg;
          this.rerender();
        },
      });
      this.refreshModels();
      if (result.ok && this.onSwitchModel) {
        const nextMode = await this.onSwitchModel(selected.id as ModelTierId);
        this.uiState.activeEtaMode = nextMode;
      }
      this.uiState.statusBanner = result.message;
    } catch (err) {
      this.uiState.statusBanner = `Install failed: ${err instanceof Error ? err.message : String(err)}`;
    } finally {
      this.uiState.modelBusy = false;
      this.rerender();
    }
  }

  private readonly handleKey = (key: string): void => {
    // Quit
    if (key === '\u0003' || key === 'q' || key === 'Q') {
      this.onQuit();
      return;
    }

    // Mute
    if (key === 'm' || key === 'M') {
      this.onToggleMute();
      return;
    }

    // Open web dashboard
    if (key === 'o' || key === 'O') {
      this.onOpenWeb();
      return;
    }

    // Direct tab switching
    if (key === '1') {
      this.switchTab('live');
      return;
    }
    if (key === '2') {
      this.switchTab('history');
      return;
    }
    if (key === '3') {
      this.switchTab('models');
      return;
    }

    // Tab / Left / Right cycle views
    if (key === '\t' || key === '\x1b[C') {
      const next = (TABS.indexOf(this.uiState.activeTab) + 1) % TABS.length;
      this.switchTab(TABS[next]);
      return;
    }
    if (key === '\x1b[D') {
      const prev = (TABS.indexOf(this.uiState.activeTab) - 1 + TABS.length) % TABS.length;
      this.switchTab(TABS[prev]);
      return;
    }

    // Up / Down navigation
    if (key === '\x1b[A' || key === 'k' || key === 'K') {
      this.moveSelection(-1);
      return;
    }
    if (key === '\x1b[B' || key === 'j' || key === 'J') {
      this.moveSelection(1);
      return;
    }

    // Escape closes session inspector or returns to Live tab
    if (key === '\x1b') {
      if (this.uiState.activeTab === 'live' && this.uiState.inspectSession) {
        this.uiState.inspectSession = false;
        this.rerender();
      } else if (this.uiState.activeTab !== 'live') {
        this.switchTab('live');
      }
      return;
    }

    // Enter / Space / D
    if (key === '\r' || key === '\n' || key === ' ') {
      if (this.uiState.activeTab === 'live' && (this.lastSnapshot?.sessions.length ?? 0) > 0) {
        this.uiState.inspectSession = !this.uiState.inspectSession;
        this.rerender();
      } else if (this.uiState.activeTab === 'models') {
        void this.activateSelectedModel();
      }
      return;
    }

    if ((key === 'd' || key === 'D') && this.uiState.activeTab === 'models') {
      void this.activateSelectedModel();
    }
  };
}
