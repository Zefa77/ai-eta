#!/usr/bin/env node
import { Command } from 'commander';
import { exec } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { runBackfill } from './adapters/backfill.js';
import { LogWatcher } from './adapters/watcher.js';
import { DemoReplayer } from './demo/demoReplayer.js';
import {
  createEtaProvider,
  formatModelDisplayName,
  resolveAgentEtaRuntime,
} from './engine/etaProvider.js';
import { SessionTracker } from './engine/sessionTracker.js';
import {
  AGENT_ETA_REPO_WEB,
  AGENT_ETA_WHITEPAPER_WEB,
  BENCHMARK_BASELINES,
  DEFAULT_HF_REPO,
  DEFAULT_HF_REPO_WEB,
  FRONTIER_BENCHMARK_SLICE,
  getInstalledModels,
  getModelEntry,
  getModelStatuses,
  hasAnyInstalledModel,
  installAllModels,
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

  console.log('\nLynxpace ETA Models — lynxhorizon-1 (pick 1 of the 3, or install all 3)\n');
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

  console.log('\n  Commands:');
  console.log('    lynxpace setup                       Interactive picker (1 of 3, or all 3)');
  console.log('    lynxpace models install lite         CPU ~4 MB (recommended)');
  console.log(`    lynxpace models install flash        GPU ~0.9 GB (rwkv-0.4b.pth)`);
  console.log(`    lynxpace models install pro          GPU ~3.1 GB (rwkv-1.5b.pth)`);
  console.log('    lynxpace models install all          Install all 3 models (~4.0 GB total)');
  console.log('    lynxpace models use <tier>           Switch active model (lite|flash|pro)');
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

type SetupChoice = ModelTierId | 'all';

async function pickTierInteractively(banner?: string): Promise<SetupChoice> {
  const statuses = getModelStatuses();
  console.log(
    banner ??
      '\nChoose a lynxhorizon-1 model to download (pick 1 of the 3, or install all 3):\n'
  );
  statuses.forEach((m, idx) => {
    const tag = m.recommended ? ' [RECOMMENDED]' : ' [GPU]';
    const inst = m.installed ? ' (already installed)' : '';
    console.log(`  [${idx + 1}] ${m.displayName}${tag}${inst}`);
    console.log(
      `      Size: ${m.downloadSize} · Median ${m.medianErrorSec}s · ETA MAE ${m.etaMaeSec}s · ${m.latencyMs} ms (${m.latencyDevice})`
    );
  });
  console.log('  [4] Install all three models [CPU + GPU · ~4.0 GB total]');
  console.log('      Downloads lite + flash + pro and sets lite as your active default.\n');

  while (true) {
    const raw = (
      await promptInteractiveChoice('Select a model [1=lite, 2=flash, 3=pro, 4=all] (default 1): ')
    ).toLowerCase();
    if (!raw || raw === '1' || raw === 'lite') return 'lite';
    if (raw === '2' || raw === 'flash' || raw === 'rwkv-0.4b') return 'flash';
    if (raw === '3' || raw === 'pro' || raw === 'rwkv-1.5b') return 'pro';
    if (raw === '4' || raw === 'all' || raw === 'all-three') return 'all';
    console.log('  Please enter 1, 2, 3, or 4 (or lite / flash / pro / all).');
  }
}

async function runModelInstall(
  rawTier: string,
  opts: { hfRepo?: string; file?: string; weights?: string }
): Promise<boolean> {
  const normalized = rawTier.trim().toLowerCase();

  if (normalized === 'all' || normalized === 'all-three') {
    console.log('\nInstalling all 3 lynxhorizon-1 models (lite + flash + pro, ~4.0 GB total)...');
    const res = await installAllModels({
      hfRepo: opts.hfRepo,
      onProgress: (msg) => console.log(`  • ${msg}`),
    });
    if (res.ok) {
      console.log(`\n✓ ${res.message}\n`);
      return true;
    }
    console.error(`\n✗ ${res.message}\n`);
    process.exitCode = 1;
    return false;
  }

  const entry = getModelEntry(normalized);
  if (!entry) {
    console.error(`Unknown model "${rawTier}". Choose one of: lite, flash, pro, or all.`);
    process.exitCode = 1;
    return false;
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
    return true;
  }
  console.error(`\n✗ ${res.message}\n`);
  process.exitCode = 1;
  return false;
}

async function ensureModelReadyForLive(options: CliOptions): Promise<boolean> {
  const requestedMode = (
    options.etaMode ??
    process.env.LYNXPACE_ETA_MODE ??
    process.env.LYNXSPACE_ETA_MODE ??
    'auto'
  )
    .trim()
    .toLowerCase();

  if (requestedMode === 'mock') {
    return true;
  }

  // If user pointed directly at a custom or cwd predict.py, allow it immediately
  const runtime = resolveAgentEtaRuntime({ predictScript: options.predictScript });
  if (runtime.script && hasAnyInstalledModel()) {
    // Ensure active model in config actually has weights installed; otherwise select an installed tier
    const cfg = loadModelConfig();
    const installed = getInstalledModels();
    if (installed.length > 0 && !installed.some((m) => m.id === cfg.activeModel)) {
      setActiveModel(installed[0].id);
    }
    return true;
  }
  if (runtime.script && (options.predictScript || process.env.LYNXPACE_PREDICT_SCRIPT)) {
    return true;
  }

  // Live mode requires downloading at least one lynxhorizon-1 model
  if (process.stdin.isTTY && process.stdout.isTTY) {
    const chosen = await pickTierInteractively(
      '\nWelcome to Lynxpace! A lynxhorizon-1 ETA model is required for live tracking.\n' +
        'Pick one of the three models to download, or install all three (tip: use --demo to preview without downloading):\n'
    );
    return await runModelInstall(chosen, {});
  }

  console.error(
    '\nLynxpace requires a lynxhorizon-1 ETA model before watching live sessions.\n' +
      'Choose one of the three models (or install all three):\n' +
      '  lynxpace models install lite    # CPU ~4 MB (recommended)\n' +
      '  lynxpace models install flash   # GPU ~0.9 GB\n' +
      '  lynxpace models install pro     # GPU ~3.1 GB\n' +
      '  lynxpace models install all     # Install all 3 (~4.0 GB total)\n' +
      '\nOr run "lynxpace --demo" to preview without downloading a model.\n'
  );
  process.exitCode = 1;
  return false;
}

async function runApp(options: CliOptions): Promise<void> {
  const isDemo = Boolean(options.demo);

  if (!isDemo) {
    const ready = await ensureModelReadyForLive(options);
    if (!ready) {
      return;
    }
  }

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
  .option('--demo', 'Replay live simulated sessions across all 5 AI tools (no model download)')
  .option('-p, --port <number>', 'Port for the local web dashboard', '4310')
  .option('--open', 'Automatically open the web dashboard in your browser')
  .option('--mute', 'Mute completion and waiting chimes')
  .option('--no-hud', 'Disable the interactive TUI and only run the web dashboard')
  .option(
    '--eta-mode <mode>',
    'ETA model mode: auto, lite (recommended), flash (rwkv-0.4b), pro (rwkv-1.5b), or mock'
  )
  .option('--predict-script <path>', 'Path to agent-eta predict.py daemon script')
  .action(async (options: CliOptions) => {
    await runApp(options);
  });

program
  .command('watch')
  .description('Watch all 5 local AI coding tools in the interactive TUI (default command)')
  .option('--demo', 'Replay live simulated sessions across all 5 AI tools (no model download)')
  .option('-p, --port <number>', 'Port for the local web dashboard', '4310')
  .option('--open', 'Automatically open the web dashboard in your browser')
  .option('--mute', 'Mute completion and waiting chimes')
  .option('--no-hud', 'Disable the interactive TUI and only run the web dashboard')
  .option(
    '--eta-mode <mode>',
    'ETA model mode: auto, lite (recommended), flash (rwkv-0.4b), pro (rwkv-1.5b), or mock'
  )
  .option('--predict-script <path>', 'Path to agent-eta predict.py daemon script')
  .action(async (options: CliOptions) => {
    await runApp(options);
  });

program
  .command('setup [tier]')
  .description('Pick and download a lynxhorizon-1 model (lite, flash, pro, or all)')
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
  .description('List benchmarks, download 1 or all 3 models, switch active model, or remove weights')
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
  .description('Download a single model (lite, flash, pro) or all three (all)')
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
  .description('Set the active ETA model (lite, flash, or pro)')
  .action((tier: string) => {
    const entry = getModelEntry(tier);
    if (!entry) {
      console.error(`Unknown model "${tier}". Choose one of: lite, flash, pro.`);
      process.exitCode = 1;
      return;
    }
    setActiveModel(entry.id as ModelTierId);
    console.log(`✓ Active ETA model set to ${entry.displayName}.`);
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
