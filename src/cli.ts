#!/usr/bin/env node
import { Command } from 'commander';
import { exec } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBackfill } from './adapters/backfill.js';
import { LogWatcher } from './adapters/watcher.js';
import { DemoReplayer } from './demo/demoReplayer.js';
import { createEtaProvider, formatModelDisplayName } from './engine/etaProvider.js';
import { SessionTracker } from './engine/sessionTracker.js';
import {
  AGENT_ETA_REPO_WEB,
  getModelEntry,
  getModelStatuses,
  installModel,
  loadModelConfig,
  setActiveModel,
  type ActiveModelSetting,
  type ModelTierId,
} from './models/manager.js';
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

function printModelsList(): void {
  const statuses = getModelStatuses();
  const cfg = loadModelConfig();

  console.log('\nLynxpace ETA Models (powered by notnotnotnoone/agent-eta — lynxhorizon-1)\n');
  for (const m of statuses) {
    const state = m.active
      ? 'ACTIVE'
      : m.installed
        ? 'INSTALLED'
        : m.recommended
          ? 'RECOMMENDED (not installed)'
          : 'OPTIONAL (not installed)';
    console.log(`  ${m.id.padEnd(8)} ${m.displayName.padEnd(20)} [${state}]`);
    console.log(`           ${m.summary}`);
    console.log(
      `           Benchmarks: median ${m.medianErrorSec}s · token MAE ${Math.round(m.tokenMae)} · step MAE ${m.stepMae}`
    );
    console.log(`           Hardware:   ${m.hardware}`);
    console.log(`           Note:       ${m.tradeoffNote}\n`);
  }

  const localState = cfg.activeModel === 'local' ? 'ACTIVE' : 'BUILT-IN';
  console.log(`  ${'local'.padEnd(8)} ${'local-sqlite'.padEnd(20)} [${localState}]`);
  console.log('           Zero-Python local SQLite history calibration (always available).\n');
  console.log('Commands:');
  console.log('  lynxpace setup                       Install lynxhorizon-1 lite (recommended)');
  console.log('  lynxpace models install <tier>       Install lite, flash, or pro');
  console.log('  lynxpace models use <tier>           Switch active model (lite|flash|pro|local)');
  console.log(`  Repo: ${AGENT_ETA_REPO_WEB}\n`);
}

async function runModelInstall(
  rawTier: string,
  opts: { hfRepo?: string; weights?: string }
): Promise<void> {
  const entry = getModelEntry(rawTier);
  if (!entry) {
    console.error(`Unknown model "${rawTier}". Choose one of: lite, flash, pro.`);
    process.exitCode = 1;
    return;
  }

  console.log(`\nInstalling ${entry.displayName} (${entry.hardware})...`);
  if (!entry.recommended) {
    console.log(`Note: ${entry.tradeoffNote}`);
  }

  const res = await installModel(entry.id as ModelTierId, {
    hfRepo: opts.hfRepo,
    weightsPath: opts.weights,
    onProgress: (msg) => console.log(`  • ${msg}`),
  });

  if (res.ok) {
    console.log(`\n✓ ${res.message}\n`);
  } else {
    console.error(`\n✗ ${res.message}\n`);
    process.exitCode = 1;
  }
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
    await tracker.getEtaProvider().stop();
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
      activeEtaMode: tracker.getEtaProvider().mode,
      onToggleMute: () => {
        tracker.toggleMute();
        pushFrame();
      },
      onOpenWeb: () => openBrowser(server.url),
      onSwitchModel: async (setting: ActiveModelSetting) => {
        if (isDemo) return 'mock';
        const nextProvider = createEtaProvider({
          mode: setting,
          predictScript: options.predictScript,
          store,
        });
        await tracker.setEtaProvider(nextProvider);
        pushFrame();
        return nextProvider.mode;
      },
      onQuit: () => void shutdown(),
    });
    hud.start();
    hud.render(tracker.tick());
  } else {
    console.log(
      `Lynxpace (${isDemo ? 'demo' : 'live'} · ${formatModelDisplayName(tracker.getEtaProvider().mode)}) running at ${server.url}`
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
    '100% local, zero-API-key interactive TUI & ETA flight tracker for AI coding agents'
  )
  .version('0.1.0')
  .option('--demo', 'Replay live simulated sessions across all 5 AI tools')
  .option('-p, --port <number>', 'Port for the local web dashboard', '4310')
  .option('--open', 'Automatically open the web dashboard in your browser')
  .option('--mute', 'Mute completion and waiting chimes')
  .option('--no-hud', 'Disable the interactive TUI and only run the web dashboard')
  .option(
    '--eta-mode <mode>',
    'ETA model mode: auto, lite (recommended), flash (rwkv-0.4b), pro (rwkv-1.5b), local, or mock'
  )
  .option('--predict-script <path>', 'Path to agent-eta predict.py daemon script')
  .action(async (options: CliOptions) => {
    await runApp(options);
  });

program
  .command('watch')
  .description('Watch all 5 local AI coding tools in the interactive TUI (default command)')
  .option('--demo', 'Replay live simulated sessions across all 5 AI tools')
  .option('-p, --port <number>', 'Port for the local web dashboard', '4310')
  .option('--open', 'Automatically open the web dashboard in your browser')
  .option('--mute', 'Mute completion and waiting chimes')
  .option('--no-hud', 'Disable the interactive TUI and only run the web dashboard')
  .option(
    '--eta-mode <mode>',
    'ETA model mode: auto, lite (recommended), flash (rwkv-0.4b), pro (rwkv-1.5b), local, or mock'
  )
  .option('--predict-script <path>', 'Path to agent-eta predict.py daemon script')
  .action(async (options: CliOptions) => {
    await runApp(options);
  });

program
  .command('setup [tier]')
  .description('Download & configure an agent-eta model (defaults to lite — recommended)')
  .option('--hf-repo <repo>', 'Hugging Face repo ID for flash/pro weights (e.g. user/lynxhorizon-1)')
  .option('--weights <path>', 'Path to a local .pth weights file for flash/pro')
  .action(async (tier: string | undefined, opts: { hfRepo?: string; weights?: string }) => {
    await runModelInstall(tier ?? 'lite', opts);
  });

const modelsCmd = program
  .command('models')
  .description('List, download, and switch lynxhorizon-1 ETA models (lite, flash, pro, local)')
  .action(() => {
    printModelsList();
  });

modelsCmd
  .command('list')
  .description('Show installed status, benchmarks, and recommendations for each model')
  .action(() => {
    printModelsList();
  });

modelsCmd
  .command('install <tier>')
  .description('Download and install lite (recommended), flash, or pro')
  .option('--hf-repo <repo>', 'Hugging Face repo ID for flash/pro weights')
  .option('--weights <path>', 'Path to a local .pth weights file for flash/pro')
  .action(async (tier: string, opts: { hfRepo?: string; weights?: string }) => {
    await runModelInstall(tier, opts);
  });

modelsCmd
  .command('use <tier>')
  .description('Set the default ETA model (lite, flash, pro, or local)')
  .action((tier: string) => {
    const normalized = tier.trim().toLowerCase();
    if (normalized === 'local' || normalized === 'local-sqlite') {
      setActiveModel('local');
      console.log('✓ Default ETA model set to local-sqlite (zero-Python fallback).');
      return;
    }
    const entry = getModelEntry(normalized);
    if (!entry) {
      console.error(`Unknown model "${tier}". Choose one of: lite, flash, pro, local.`);
      process.exitCode = 1;
      return;
    }
    setActiveModel(entry.id as ModelTierId);
    console.log(`✓ Default ETA model set to ${entry.displayName}.`);
  });

program.parseAsync(process.argv).catch((err) => {
  console.error('Lynxpace error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
