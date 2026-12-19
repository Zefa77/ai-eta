#!/usr/bin/env node
import { Command } from 'commander';
import { exec } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { runBackfill } from './adapters/backfill.js';
import { LogWatcher } from './adapters/watcher.js';
import { DemoReplayer } from './demo/demoReplayer.js';
import { createEtaProvider, formatModelDisplayName } from './engine/etaProvider.js';
import { SessionTracker } from './engine/sessionTracker.js';
import {
  AGENT_ETA_REPO_WEB,
  AGENT_ETA_WHITEPAPER_WEB,
  BENCHMARK_BASELINES,
  DEFAULT_HF_REPO,
  DEFAULT_HF_REPO_WEB,
  FRONTIER_BENCHMARK_SLICE,
  getModelEntry,
  getModelStatuses,
  installModel,
  loadModelConfig,
  removeModelWeights,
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

  console.log('\nLynxpace ETA Models — lynxhorizon-1 (only downloads the single model you pick)\n');
  console.log('  Models & Status:');
  for (const m of statuses) {
    const state =
      m.active && m.installed
        ? 'ACTIVE'
        : m.installed
          ? 'INSTALLED'
          : m.recommended
            ? 'RECOMMENDED (not installed)'
            : 'OPTIONAL (not installed)';
    console.log(`    ${m.id.padEnd(7)} ${m.displayName.padEnd(20)} [${state}]`);
    console.log(`            Download: ${m.downloadSize} · ${m.hardware}`);
    console.log(
      `            Bench:    median ${m.medianErrorSec}s · ETA MAE ${m.etaMaeSec}s · token MAE ${m.tokenMae.toFixed(1)} · step MAE ${m.stepMae} · ${m.latencyMs} ms (${m.latencyDevice})`
    );
    console.log(`            Note:     ${m.tradeoffNote}\n`);
  }

  const localState = cfg.activeModel === 'local' ? 'ACTIVE' : 'BUILT-IN';
  console.log(`    ${'local'.padEnd(7)} ${'local-sqlite'.padEnd(20)} [${localState}]`);
  console.log('            Download: 0 MB (built-in) · Zero-Python SQLite history calibration.\n');

  console.log('  Full Held-Out Benchmark (5,104 examples across 111 sessions — agent-eta):');
  console.log(
    `    ${'Model'.padEnd(28)} ${'Token MAE'.padStart(10)} ${'Step MAE'.padStart(9)} ${'ETA MAE'.padStart(9)} ${'Median'.padStart(8)} ${'Latency'.padStart(12)}`
  );
  console.log(`    ${'-'.repeat(80)}`);
  for (const b of BENCHMARK_BASELINES) {
    const tok = b.tokenMae !== null ? b.tokenMae.toFixed(1) : '—';
    const step = b.stepMae !== null ? b.stepMae.toFixed(2) : '—';
    console.log(
      `    ${b.label.padEnd(28)} ${tok.padStart(10)} ${step.padStart(9)} ${(b.etaMaeSec.toFixed(1) + 's').padStart(9)} ${(b.medianErrorSec.toFixed(1) + 's').padStart(8)} ${b.latencyLabel.padStart(12)}`
    );
  }
  for (const m of statuses) {
    const label = m.recommended ? `${m.displayName} *` : m.displayName;
    console.log(
      `    ${label.padEnd(28)} ${m.tokenMae.toFixed(1).padStart(10)} ${m.stepMae.toFixed(2).padStart(9)} ${(m.etaMaeSec.toFixed(1) + 's').padStart(9)} ${(m.medianErrorSec.toFixed(1) + 's').padStart(8)} ${(m.latencyMs.toFixed(1) + ' ms').padStart(12)}`
    );
  }

  console.log('\n  100-Row Slice vs Frontier CLIs (docs/whitepaper.md §7.2):');
  for (const row of FRONTIER_BENCHMARK_SLICE) {
    console.log(
      `    ${row.label.padEnd(24)} ETA MAE ${row.etaMaeSec.toFixed(1)}s · med ${row.medianErrorSec.toFixed(1)}s · ${row.flopsPerQuery.padEnd(13)} (${row.harness})`
    );
  }

  console.log('\n  Commands (each downloads ONLY the chosen model):');
  console.log('    lynxpace setup                       Interactive model picker');
  console.log('    lynxpace models install lite         CPU ~4 MB (recommended, bundled in agent-eta)');
  console.log(`    lynxpace models install flash        GPU ~0.9 GB (rwkv-0.4b.pth from ${DEFAULT_HF_REPO})`);
  console.log(`    lynxpace models install pro          GPU ~3.1 GB (rwkv-1.5b.pth from ${DEFAULT_HF_REPO})`);
  console.log('    lynxpace models use <tier>           Switch active model (lite|flash|pro|local)');
  console.log('    lynxpace models remove <tier>        Delete an optional .pth checkpoint (flash|pro)');
  console.log(`\n  Weights:     ${DEFAULT_HF_REPO_WEB}`);
  console.log(`  Benchmarks:  ${AGENT_ETA_REPO_WEB}`);
  console.log(`  Whitepaper:  ${AGENT_ETA_WHITEPAPER_WEB}\n`);
}

function promptInteractiveChoice(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function pickTierInteractively(): Promise<ActiveModelSetting> {
  const statuses = getModelStatuses();
  console.log('\nChoose which single ETA model to install (Lynxpace never downloads all models):\n');
  statuses.forEach((m, idx) => {
    const tag = m.recommended ? ' [RECOMMENDED]' : ' [OPTIONAL GPU]';
    const inst = m.installed ? ' (already installed)' : '';
    console.log(`  [${idx + 1}] ${m.displayName}${tag}${inst}`);
    console.log(
      `      Size: ${m.downloadSize} · Median ${m.medianErrorSec}s · ETA MAE ${m.etaMaeSec}s · ${m.latencyMs} ms (${m.latencyDevice})`
    );
  });
  console.log('  [4] local-sqlite [BUILT-IN · 0 MB download]');
  console.log('      Zero-Python local SQLite history calibration.\n');

  const raw = (await promptInteractiveChoice('Pick a model [1-4] (default 1 = lite): ')).toLowerCase();
  if (!raw || raw === '1' || raw === 'lite') return 'lite';
  if (raw === '2' || raw === 'flash' || raw === 'rwkv-0.4b') return 'flash';
  if (raw === '3' || raw === 'pro' || raw === 'rwkv-1.5b') return 'pro';
  if (raw === '4' || raw === 'local' || raw === 'local-sqlite') return 'local';
  console.log(`Unrecognized selection "${raw}", defaulting to lite.`);
  return 'lite';
}

async function runModelInstall(
  rawTier: string,
  opts: { hfRepo?: string; file?: string; weights?: string }
): Promise<void> {
  const normalized = rawTier.trim().toLowerCase();
  if (normalized === 'local' || normalized === 'local-sqlite') {
    setActiveModel('local');
    console.log('\n✓ Default ETA model set to local-sqlite (0 MB download, zero Python).\n');
    return;
  }

  const entry = getModelEntry(normalized);
  if (!entry) {
    console.error(`Unknown model "${rawTier}". Choose one of: lite, flash, pro, local.`);
    process.exitCode = 1;
    return;
  }

  console.log(`\nInstalling ONLY ${entry.displayName} (${entry.downloadSize})...`);
  if (!entry.recommended) {
    console.log(`Note: ${entry.tradeoffNote}`);
  }

  const res = await installModel(entry.id as ModelTierId, {
    hfRepo: opts.hfRepo,
    hfFilename: opts.file,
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
  .description('Pick and download a single agent-eta model (lite, flash, pro, or local)')
  .option('--hf-repo <repo>', `Hugging Face repo ID (default: ${DEFAULT_HF_REPO})`)
  .option('--file <filename>', 'Override Hugging Face checkpoint filename (e.g. rwkv-1.5b-ep1.pth)')
  .option('--weights <path>', 'Path to a local .pth weights file for flash/pro')
  .action(
    async (
      tier: string | undefined,
      opts: { hfRepo?: string; file?: string; weights?: string }
    ) => {
      const chosen =
        tier ?? (process.stdin.isTTY && process.stdout.isTTY ? await pickTierInteractively() : 'lite');
      await runModelInstall(chosen, opts);
    }
  );

const modelsCmd = program
  .command('models')
  .description('List benchmarks, download a single model, switch, or remove weights')
  .action(() => {
    printModelsList();
  });

modelsCmd
  .command('list')
  .description('Show installed status, download sizes, and full benchmarks for each model')
  .action(() => {
    printModelsList();
  });

modelsCmd
  .command('install <tier>')
  .description('Download ONLY the selected model (lite, flash, or pro)')
  .option('--hf-repo <repo>', `Hugging Face repo ID (default: ${DEFAULT_HF_REPO})`)
  .option('--file <filename>', 'Override Hugging Face checkpoint filename (e.g. rwkv-1.5b-ep1.pth)')
  .option('--weights <path>', 'Path to a local .pth weights file for flash/pro')
  .action(
    async (tier: string, opts: { hfRepo?: string; file?: string; weights?: string }) => {
      await runModelInstall(tier, opts);
    }
  );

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

modelsCmd
  .command('remove <tier>')
  .description('Remove an optional downloaded .pth checkpoint (flash or pro)')
  .action((tier: string) => {
    const entry = getModelEntry(tier);
    if (!entry) {
      console.error(`Unknown model "${tier}". Choose one of: flash, pro.`);
      process.exitCode = 1;
      return;
    }
    const res = removeModelWeights(entry.id as ModelTierId);
    if (res.ok) {
      console.log(`✓ ${res.message}`);
    } else {
      console.error(`✗ ${res.message}`);
      process.exitCode = 1;
    }
  });

program.parseAsync(process.argv).catch((err) => {
  console.error('Lynxpace error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
