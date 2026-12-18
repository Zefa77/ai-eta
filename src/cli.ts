#!/usr/bin/env node
import { Command } from 'commander';
import { exec } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBackfill } from './adapters/backfill.js';
import { LogWatcher } from './adapters/watcher.js';
import { DemoReplayer } from './demo/demoReplayer.js';
import { createEtaProvider } from './engine/etaProvider.js';
import { SessionTracker } from './engine/sessionTracker.js';
import { startServer } from './server/httpServer.js';
import { SqliteEtaStore, createStore } from './store/index.js';
import { playChime } from './tui/chime.js';
import { TerminalHud } from './tui/hud.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST_DIR = path.resolve(__dirname, 'web');

interface CliOptions {
  demo?: boolean;
  port: string;
  open?: boolean;
  mute?: boolean;
  hud: boolean;
  etaMode?: string;
  predictScript?: string;
}

function openBrowser(url: string): void {
  const cmd =
    process.platform === 'win32'
      ? `start "" "${url}"`
      : process.platform === 'darwin'
        ? `open "${url}"`
        : `xdg-open "${url}"`;
  exec(cmd, () => {
    // Ignore browser launch failures
  });
}

async function runApp(options: CliOptions): Promise<void> {
  const isDemo = Boolean(options.demo);
  const port = Number.parseInt(options.port, 10) || 4310;
  const store = isDemo ? new SqliteEtaStore(':memory:') : createStore();
  const etaProvider = createEtaProvider({
    mode: isDemo ? 'mock' : options.etaMode,
    predictScript: options.predictScript,
    store,
  });
  etaProvider.start();

  const tracker = new SessionTracker(store, {
    mode: isDemo ? 'demo' : 'live',
    muted: Boolean(options.mute),
    etaProvider,
  });

  let watcher: LogWatcher | null = null;
  let demoReplayer: DemoReplayer | null = null;
  let hud: TerminalHud | null = null;
  let tickInterval: NodeJS.Timeout | null = null;

  const server = await startServer({
    port,
    tracker,
    store,
    webDistDir: WEB_DIST_DIR,
    onToggleMute: () => {
      const next = tracker.toggleMute();
      const snap = tracker.tick();
      hud?.render(snap);
      return next;
    },
  });

  const pushFrame = () => {
    const snap = tracker.tick();
    hud?.render(snap);
    server.broadcastSnapshot(snap);
  };

  tracker.onNotification((evt) => {
    playChime(evt.type, tracker.isMuted());
    server.broadcastNotification(evt);
  });

  const shutdown = async () => {
    if (tickInterval) clearInterval(tickInterval);
    demoReplayer?.stop();
    await watcher?.stop();
    tracker.dispose();
    await etaProvider.stop();
    hud?.stop();
    await server.close();
    store.close();
    process.exit(0);
  };

  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());

  if (isDemo) {
    demoReplayer = new DemoReplayer(store, tracker, { onUpdate: pushFrame });
    demoReplayer.start();
  } else {
    const backfill = runBackfill(store);
    tracker.setDetectedTools(backfill.detectedTools);
    watcher = new LogWatcher(tracker, { onUpdate: pushFrame });
    watcher.start();
  }

  if (options.hud && process.stdout.isTTY) {
    hud = new TerminalHud({
      dashboardUrl: server.url,
      onToggleMute: () => {
        tracker.toggleMute();
        pushFrame();
      },
      onQuit: () => void shutdown(),
    });
    hud.start();
    hud.render(tracker.tick());
  } else {
    console.log(
      `Lynxpace (${isDemo ? 'demo' : 'live'}) running at ${server.url}`
    );
  }

  if (options.open) {
    openBrowser(server.url);
  }

  tickInterval = setInterval(pushFrame, 1000);
}

const program = new Command();

program
  .name('lynxpace')
  .description(
    '100% local, zero-API-key flight tracker & ETA speedometer for AI coding agents'
  )
  .version('0.1.0')
  .option('--demo', 'Replay live simulated sessions across all 5 AI tools')
  .option('-p, --port <number>', 'Port for the local web dashboard', '4310')
  .option('--open', 'Automatically open the web dashboard in your browser')
  .option('--mute', 'Mute completion and waiting chimes')
  .option('--no-hud', 'Disable the terminal HUD and only run the web dashboard')
  .option(
    '--eta-mode <mode>',
    'ETA provider mode: auto (LinkHorizon-1 if predict.py found, else local-sqlite), rwkv-1.5b, rwkv-0.4b, lite, local, or mock'
  )
  .option('--predict-script <path>', 'Path to LinkHorizon-1 predict.py daemon script')
  .action(async (options: CliOptions) => {
    await runApp(options);
  });

program
  .command('watch')
  .description('Watch all 5 local AI coding tools (default command)')
  .option('--demo', 'Replay live simulated sessions across all 5 AI tools')
  .option('-p, --port <number>', 'Port for the local web dashboard', '4310')
  .option('--open', 'Automatically open the web dashboard in your browser')
  .option('--mute', 'Mute completion and waiting chimes')
  .option('--no-hud', 'Disable the terminal HUD and only run the web dashboard')
  .option(
    '--eta-mode <mode>',
    'ETA provider mode: auto (LinkHorizon-1 if predict.py found, else local-sqlite), rwkv-1.5b, rwkv-0.4b, lite, local, or mock'
  )
  .option('--predict-script <path>', 'Path to LinkHorizon-1 predict.py daemon script')
  .action(async (options: CliOptions) => {
    await runApp(options);
  });

program.parseAsync(process.argv).catch((err) => {
  console.error('Lynxpace error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
