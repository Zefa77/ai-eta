import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type ModelTierId = 'lite' | 'flash' | 'pro';
export type ActiveModelSetting = ModelTierId;

export const AGENT_ETA_REPO_WEB = 'https://github.com/notnotnotnoone/agent-eta';
export const AGENT_ETA_REPO_GIT = 'https://github.com/notnotnotnoone/agent-eta.git';
export const AGENT_ETA_WHITEPAPER_WEB =
  'https://github.com/notnotnotnoone/agent-eta/blob/main/docs/whitepaper.md';
export const DEFAULT_HF_REPO = 'notnotnotnoone/lynxhorizon-1';
export const DEFAULT_HF_REPO_WEB = `https://huggingface.co/${DEFAULT_HF_REPO}`;

export interface ModelCatalogEntry {
  id: ModelTierId;
  displayName: string;
  predictMode: 'lite' | 'rwkv-0.4b' | 'rwkv-1.5b';
  recommended: boolean;
  architecture: string;
  hardware: string;
  downloadSize: string;
  medianErrorSec: number;
  etaMaeSec: number;
  tokenMae: number;
  stepMae: number;
  latencyMs: number;
  latencyDevice: string;
  flopsPerQuery: string;
  summary: string;
  tradeoffNote: string;
  weightsRelPath: string;
  hfFilename: string;
  bundledInRepo: boolean;
  sourceUrl: string;
}

export interface BenchmarkBaselineRow {
  label: string;
  tokenMae: number | null;
  stepMae: number | null;
  etaMaeSec: number;
  medianErrorSec: number;
  latencyLabel: string;
}

/**
 * Full held-out split from notnotnotnoone/agent-eta (5,104 examples across 111 sessions).
 */
export const BENCHMARK_BASELINES: readonly BenchmarkBaselineRow[] = [
  {
    label: 'Always typical median',
    tokenMae: 4379.4,
    stepMae: 6.57,
    etaMaeSec: 102.0,
    medianErrorSec: 27.3,
    latencyLabel: '0.0 ms',
  },
  {
    label: 'Stats only (XGBoost)',
    tokenMae: 4056.3,
    stepMae: 5.86,
    etaMaeSec: 93.7,
    medianErrorSec: 24.8,
    latencyLabel: '0.0 ms',
  },
  {
    label: 'Direct-seconds ablation',
    tokenMae: null,
    stepMae: null,
    etaMaeSec: 91.3,
    medianErrorSec: 25.1,
    latencyLabel: '0.0 ms',
  },
] as const;

export interface FrontierComparisonRow {
  label: string;
  tokenMae: number;
  etaMaeSec: number;
  medianErrorSec: number;
  flopsPerQuery: string;
  harness: string;
}

/**
 * 100-row stratified slice from docs/whitepaper.md Section 7.2.
 */
export const FRONTIER_BENCHMARK_SLICE: readonly FrontierComparisonRow[] = [
  {
    label: 'lynxhorizon-1 lite',
    tokenMae: 3699,
    etaMaeSec: 97.4,
    medianErrorSec: 23.0,
    flopsPerQuery: '1.0e10',
    harness: 'local (CPU)',
  },
  {
    label: 'lynxhorizon-1 pro (ep1)',
    tokenMae: 3461,
    etaMaeSec: 97.5,
    medianErrorSec: 19.8,
    flopsPerQuery: '1.0e12',
    harness: 'local (GPU)',
  },
  {
    label: 'claude-sonnet-5.5',
    tokenMae: 3407,
    etaMaeSec: 94.5,
    medianErrorSec: 22.7,
    flopsPerQuery: '2.3e13–7.8e13',
    harness: 'Claude Code',
  },
  {
    label: 'deepseek-v4.1-flash',
    tokenMae: 3370,
    etaMaeSec: 97.4,
    medianErrorSec: 27.1,
    flopsPerQuery: '1.4e13',
    harness: 'opencode',
  },
  {
    label: 'kimi-k3.1-pro',
    tokenMae: 3440,
    etaMaeSec: 99.6,
    medianErrorSec: 27.3,
    flopsPerQuery: '2.9e14',
    harness: 'opencode',
  },
  {
    label: 'gpt-6-luna',
    tokenMae: 3842,
    etaMaeSec: 100.2,
    medianErrorSec: 25.8,
    flopsPerQuery: '8.3e12–3.1e13',
    harness: 'opencode',
  },
] as const;

export const MODEL_CATALOG: readonly ModelCatalogEntry[] = [
  {
    id: 'lite',
    displayName: 'lynxhorizon-1 lite',
    predictMode: 'lite',
    recommended: true,
    architecture: 'BGE-small embeddings + dual-head XGBoost (20/80 quantile)',
    hardware: 'CPU only',
    downloadSize: '~4 MB (+ ~130 MB bge-small on 1st run)',
    medianErrorSec: 23.8,
    etaMaeSec: 93.1,
    tokenMae: 4027.7,
    stepMae: 5.74,
    latencyMs: 50.4,
    latencyDevice: 'CPU',
    flopsPerQuery: '~1.0e10',
    summary: 'Recommended — lowest overall error (23.8s med), runs on laptop CPU.',
    tradeoffNote:
      'Beats Flash, Pro, and baselines on the full 5,104-example held-out split; bundled in agent-eta (no .pth download).',
    weightsRelPath: path.join('models', 'lite.json'),
    hfFilename: 'lite.json',
    bundledInRepo: true,
    sourceUrl: AGENT_ETA_REPO_WEB,
  },
  {
    id: 'flash',
    displayName: 'lynxhorizon-1 flash',
    predictMode: 'rwkv-0.4b',
    recommended: false,
    architecture: 'RWKV-7 0.4B LoRA (rwkv7-g1d-0.4b, BlinkDL)',
    hardware: 'GPU recommended (requires torch + rwkv)',
    downloadSize: '~0.9 GB (rwkv-0.4b.pth only)',
    medianErrorSec: 25.0,
    etaMaeSec: 107.9,
    tokenMae: 4512.7,
    stepMae: 8.15,
    latencyMs: 1231.6,
    latencyDevice: 'GPU (CUDA)',
    flopsPerQuery: '~2.7e11',
    summary: 'Optional RWKV-7 0.4B checkpoint (~0.9 GB single file).',
    tradeoffNote:
      'Measured negative result: higher error and GPU cost than Lite, provided as an optional standalone download.',
    weightsRelPath: path.join('models', 'rwkv-0.4b.pth'),
    hfFilename: 'rwkv-0.4b.pth',
    bundledInRepo: false,
    sourceUrl: DEFAULT_HF_REPO_WEB,
  },
  {
    id: 'pro',
    displayName: 'lynxhorizon-1 pro',
    predictMode: 'rwkv-1.5b',
    recommended: false,
    architecture: 'RWKV-7 1.5B LoRA (rwkv7-g1n-1.5b, BlinkDL)',
    hardware: 'GPU recommended (~100x compute vs Lite, torch + rwkv)',
    downloadSize: '~3.1 GB (rwkv-1.5b.pth only)',
    medianErrorSec: 27.4,
    etaMaeSec: 96.7,
    tokenMae: 4072.6,
    stepMae: 6.57,
    latencyMs: 1263.0,
    latencyDevice: 'GPU (CUDA)',
    flopsPerQuery: '~1.0e12',
    summary: 'Optional RWKV-7 1.5B checkpoint (~3.1 GB single file).',
    tradeoffNote:
      'Best on early-stage turns (6,454 vs 6,999.9 token MAE), but higher overall ETA error than Lite for ~100x compute.',
    weightsRelPath: path.join('models', 'rwkv-1.5b.pth'),
    hfFilename: 'rwkv-1.5b.pth',
    bundledInRepo: false,
    sourceUrl: DEFAULT_HF_REPO_WEB,
  },
] as const;

export interface ModelConfig {
  activeModel: ActiveModelSetting;
  hfRepo?: string;
}

export interface ModelStatusView extends ModelCatalogEntry {
  engineInstalled: boolean;
  weightsInstalled: boolean;
  installed: boolean;
  active: boolean;
  weightsPath: string;
}

export interface InstallModelOptions {
  hfRepo?: string;
  hfFilename?: string;
  weightsPath?: string;
  skipPip?: boolean;
  onProgress?: (message: string) => void;
}

export interface InstallModelResult {
  ok: boolean;
  tier: ModelTierId | 'all';
  message: string;
  needsWeightsUrl?: boolean;
}

export interface RemoveModelResult {
  ok: boolean;
  tier: ModelTierId;
  message: string;
}

export function getLynxpaceHome(): string {
  const override = process.env.LYNXPACE_HOME?.trim();
  if (override) return path.resolve(override);
  return path.join(os.homedir(), '.lynxpace');
}

export function getAgentEtaDir(): string {
  return path.join(getLynxpaceHome(), 'agent-eta');
}

export function getManagedPredictScript(): string {
  return path.join(getAgentEtaDir(), 'predict.py');
}

export function getManagedVenvDir(): string {
  return path.join(getAgentEtaDir(), '.venv');
}

export function getManagedPythonBin(): string | null {
  const venvDir = getManagedVenvDir();
  const candidates =
    process.platform === 'win32'
      ? [
          path.join(venvDir, 'Scripts', 'python.exe'),
          path.join(venvDir, 'Scripts', 'python'),
        ]
      : [
          path.join(venvDir, 'bin', 'python3'),
          path.join(venvDir, 'bin', 'python'),
        ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

export function getConfigPath(): string {
  return path.join(getLynxpaceHome(), 'config.json');
}

export function loadModelConfig(): ModelConfig {
  const cfgPath = getConfigPath();
  try {
    if (!fs.existsSync(cfgPath)) {
      return { activeModel: 'lite' };
    }
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<{
      activeModel: string;
      hfRepo: string;
    }>;
    const valid = new Set<ActiveModelSetting>(['lite', 'flash', 'pro']);
    const activeModel: ActiveModelSetting =
      parsed.activeModel && valid.has(parsed.activeModel as ActiveModelSetting)
        ? (parsed.activeModel as ActiveModelSetting)
        : 'lite';
    return {
      activeModel,
      hfRepo:
        typeof parsed.hfRepo === 'string' && parsed.hfRepo.trim()
          ? parsed.hfRepo.trim()
          : undefined,
    };
  } catch {
    return { activeModel: 'lite' };
  }
}

export function saveModelConfig(config: ModelConfig): void {
  const home = getLynxpaceHome();
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(getConfigPath(), `${JSON.stringify(config, null, 2)}\n`, 'utf8');
}

export function setActiveModel(activeModel: ActiveModelSetting, hfRepo?: string): ModelConfig {
  const current = loadModelConfig();
  const next: ModelConfig = {
    activeModel,
    hfRepo: hfRepo ?? current.hfRepo,
  };
  saveModelConfig(next);
  return next;
}

export function getModelEntry(tier: string): ModelCatalogEntry | null {
  const normalized = tier.trim().toLowerCase();
  if (normalized === 'rwkv-0.4b') return MODEL_CATALOG[1];
  if (normalized === 'rwkv-1.5b') return MODEL_CATALOG[2];
  return MODEL_CATALOG.find((m) => m.id === normalized) ?? null;
}

export function getModelDownloadUrl(
  tier: ModelTierId,
  opts: { hfRepo?: string; hfFilename?: string } = {}
): string | null {
  const entry = getModelEntry(tier);
  if (!entry || entry.bundledInRepo) return null;
  const repo =
    opts.hfRepo?.trim() ||
    process.env.LYNXPACE_HF_REPO?.trim() ||
    loadModelConfig().hfRepo ||
    DEFAULT_HF_REPO;
  const filename = opts.hfFilename?.trim() || entry.hfFilename;
  return `https://huggingface.co/${repo}/resolve/main/${filename}`;
}

export function getModelStatuses(): ModelStatusView[] {
  const engineDir = getAgentEtaDir();
  const engineInstalled = fs.existsSync(getManagedPredictScript());
  const venvPython = getManagedPythonBin();
  const config = loadModelConfig();

  return MODEL_CATALOG.map((entry) => {
    const weightsPath = path.join(engineDir, entry.weightsRelPath);
    const weightsInstalled = fs.existsSync(weightsPath);
    const installed = engineInstalled && weightsInstalled && venvPython !== null;
    return {
      ...entry,
      engineInstalled,
      weightsInstalled,
      installed,
      active: config.activeModel === entry.id,
      weightsPath,
    };
  });
}

export function getInstalledModels(): ModelStatusView[] {
  return getModelStatuses().filter((m) => m.installed);
}

export function hasAnyInstalledModel(): boolean {
  return getInstalledModels().length > 0;
}

export function removeModelWeights(tier: ModelTierId): RemoveModelResult {
  const entry = getModelEntry(tier);
  if (!entry) {
    return { ok: false, tier, message: `Unknown model tier: ${tier}` };
  }
  if (entry.bundledInRepo) {
    return {
      ok: false,
      tier,
      message: `${entry.displayName} (~4 MB) is bundled inside agent-eta and cannot be removed separately.`,
    };
  }
  const weightsPath = path.join(getAgentEtaDir(), entry.weightsRelPath);
  if (!fs.existsSync(weightsPath)) {
    return {
      ok: true,
      tier,
      message: `${entry.displayName} weights are not downloaded (${entry.hfFilename}).`,
    };
  }
  try {
    fs.unlinkSync(weightsPath);
    const cfg = loadModelConfig();
    if (cfg.activeModel === tier) {
      const remaining = getInstalledModels();
      setActiveModel(remaining[0]?.id ?? 'lite');
    }
    return {
      ok: true,
      tier,
      message: `Removed ${entry.hfFilename} for ${entry.displayName}.`,
    };
  } catch (err) {
    return {
      ok: false,
      tier,
      message: `Failed to remove ${weightsPath}: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export const SUPPORTED_PYTHON_MIN_MINOR = 10;
export const SUPPORTED_PYTHON_MAX_MINOR = 13;
export const SUPPORTED_PYTHON_RANGE_LABEL = 'Python 3.10–3.13 (3.13 recommended)';

export interface ParsedPythonVersion {
  major: number;
  minor: number;
  patch: number;
  raw: string;
}

export function parsePythonVersion(output: string): ParsedPythonVersion | null {
  const match = output.match(/Python\s+(\d+)\.(\d+)(?:\.(\d+))?/i);
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = match[3] ? Number(match[3]) : 0;
  if (!Number.isFinite(major) || !Number.isFinite(minor) || !Number.isFinite(patch)) {
    return null;
  }
  return { major, minor, patch, raw: `${major}.${minor}.${patch}` };
}

export function isSupportedPythonVersion(ver: Pick<ParsedPythonVersion, 'major' | 'minor'>): boolean {
  return (
    ver.major === 3 &&
    ver.minor >= SUPPORTED_PYTHON_MIN_MINOR &&
    ver.minor <= SUPPORTED_PYTHON_MAX_MINOR
  );
}

function runSubprocess(
  command: string,
  args: string[],
  opts: { cwd?: string; onLine?: (line: string) => void } = {}
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd: opts.cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      stdout += text;
      const lines = text.split(/\r?\n/).filter(Boolean);
      for (const line of lines) {
        opts.onLine?.(line.trim());
      }
    });
    child.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      stderr += text;
      const lines = text.split(/\r?\n/).filter(Boolean);
      for (const line of lines) {
        opts.onLine?.(line.trim());
      }
    });
    child.on('error', (err) => {
      resolve({ code: -1, stdout, stderr: err.message });
    });
    child.on('close', (code) => {
      resolve({ code: code ?? -1, stdout, stderr });
    });
  });
}

interface PythonCandidate {
  command: string;
  prefixArgs: string[];
}

type SystemPythonLookup =
  | { ok: true; command: string; prefixArgs: string[]; version: string }
  | { ok: false; unsupportedVersion: string | null };

async function detectPythonVersion(
  command: string,
  prefixArgs: string[] = []
): Promise<ParsedPythonVersion | null> {
  const res = await runSubprocess(command, [...prefixArgs, '--version']);
  if (res.code !== 0) return null;
  return parsePythonVersion(`${res.stdout}\n${res.stderr}`);
}

async function findSystemPython(): Promise<SystemPythonLookup> {
  const candidates: PythonCandidate[] = [];
  const envPython = process.env.LYNXPACE_PYTHON?.trim();
  if (envPython) {
    candidates.push({ command: envPython, prefixArgs: [] });
  }

  if (process.platform === 'win32') {
    candidates.push(
      { command: 'py', prefixArgs: ['-3.13'] },
      { command: 'py', prefixArgs: ['-3.12'] },
      { command: 'py', prefixArgs: ['-3.11'] },
      { command: 'py', prefixArgs: ['-3.10'] },
      { command: 'python3.13', prefixArgs: [] },
      { command: 'python3.12', prefixArgs: [] },
      { command: 'python3.11', prefixArgs: [] },
      { command: 'python3.10', prefixArgs: [] },
      { command: 'python', prefixArgs: [] },
      { command: 'python3', prefixArgs: [] },
      { command: 'py', prefixArgs: [] }
    );
  } else {
    candidates.push(
      { command: 'python3.13', prefixArgs: [] },
      { command: 'python3.12', prefixArgs: [] },
      { command: 'python3.11', prefixArgs: [] },
      { command: 'python3.10', prefixArgs: [] },
      { command: 'python3', prefixArgs: [] },
      { command: 'python', prefixArgs: [] }
    );
  }

  let firstUnsupported: string | null = null;
  for (const candidate of candidates) {
    const ver = await detectPythonVersion(candidate.command, candidate.prefixArgs);
    if (!ver) continue;
    if (isSupportedPythonVersion(ver)) {
      return {
        ok: true,
        command: candidate.command,
        prefixArgs: candidate.prefixArgs,
        version: ver.raw,
      };
    }
    if (!firstUnsupported) {
      firstUnsupported = ver.raw;
    }
  }
  return { ok: false, unsupportedVersion: firstUnsupported };
}

async function downloadFileWithProgress(
  url: string,
  destPath: string,
  onProgress?: (msg: string) => void
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(url, { redirect: 'follow' });
    if (!res.ok || !res.body) {
      return { ok: false, error: `HTTP ${res.status} downloading ${url}` };
    }

    const totalBytes = Number(res.headers.get('content-length') || 0);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const tmpPath = `${destPath}.part`;
    const fileStream = fs.createWriteStream(tmpPath);
    const reader = res.body.getReader();
    let downloaded = 0;
    let lastReport = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        fileStream.write(Buffer.from(value));
        downloaded += value.byteLength;
        const now = Date.now();
        if (now - lastReport >= 350) {
          lastReport = now;
          const mb = (downloaded / (1024 * 1024)).toFixed(1);
          if (totalBytes > 0) {
            const pct = Math.min(100, Math.round((downloaded / totalBytes) * 100));
            const totalMb = (totalBytes / (1024 * 1024)).toFixed(1);
            onProgress?.(`Downloading ${path.basename(destPath)}: ${mb}/${totalMb} MB (${pct}%)`);
          } else {
            onProgress?.(`Downloading ${path.basename(destPath)}: ${mb} MB...`);
          }
        }
      }
      await new Promise<void>((resolve, reject) => {
        fileStream.end(() => resolve());
        fileStream.on('error', reject);
      });
      fs.renameSync(tmpPath, destPath);
      return { ok: true };
    } catch (err) {
      fileStream.destroy();
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup failure
      }
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function installModel(
  tier: ModelTierId,
  opts: InstallModelOptions = {}
): Promise<InstallModelResult> {
  const entry = getModelEntry(tier);
  if (!entry) {
    return { ok: false, tier, message: `Unknown model tier: ${tier}` };
  }

  const report = (msg: string) => opts.onProgress?.(msg);
  const home = getLynxpaceHome();
  const engineDir = getAgentEtaDir();
  fs.mkdirSync(home, { recursive: true });

  // 1. Clone or update notnotnotnoone/agent-eta (lightweight runtime only — no RWKV .pth files)
  if (!fs.existsSync(getManagedPredictScript())) {
    report(`Cloning agent-eta runtime from ${AGENT_ETA_REPO_WEB}...`);
    const cloneRes = await runSubprocess('git', [
      'clone',
      '--depth',
      '1',
      AGENT_ETA_REPO_GIT,
      engineDir,
    ]);
    if (cloneRes.code !== 0) {
      return {
        ok: false,
        tier,
        message: `Failed to clone agent-eta (is git installed?): ${cloneRes.stderr.trim() || 'git exited non-zero'}`,
      };
    }
  } else {
    report('agent-eta runtime already present; checking for updates...');
    await runSubprocess('git', ['pull', '--ff-only'], { cwd: engineDir });
  }

  // 2. Create Python venv (strictly Python 3.10-3.13) and install core requirements
  let venvPython = getManagedPythonBin();
  if (venvPython) {
    const existingVer = await detectPythonVersion(venvPython);
    if (!existingVer || !isSupportedPythonVersion(existingVer)) {
      report(
        `Existing .venv uses unsupported Python ${existingVer?.raw ?? 'unknown'}; recreating with ${SUPPORTED_PYTHON_RANGE_LABEL}...`
      );
      fs.rmSync(getManagedVenvDir(), { recursive: true, force: true });
      venvPython = null;
    }
  }

  if (!venvPython) {
    const sysPython = await findSystemPython();
    if (!sysPython.ok) {
      const installHint =
        process.platform === 'win32'
          ? 'Install Python 3.13 (e.g. `winget install Python.Python.3.13`), open a new terminal, and retry.'
          : 'Install Python 3.13 (e.g. `brew install python@3.13` on macOS) and retry.';
      const reason = sysPython.unsupportedVersion
        ? `Found Python ${sysPython.unsupportedVersion}, which is not supported.`
        : 'No compatible Python interpreter was found on PATH.';
      return {
        ok: false,
        tier,
        message: `${reason} Lynxpace requires ${SUPPORTED_PYTHON_RANGE_LABEL} (Python 3.14+ is not supported). ${installHint}`,
      };
    }
    report(`Creating isolated Python ${sysPython.version} virtual environment...`);
    const venvRes = await runSubprocess(sysPython.command, [
      ...sysPython.prefixArgs,
      '-m',
      'venv',
      getManagedVenvDir(),
    ]);
    if (venvRes.code !== 0) {
      return {
        ok: false,
        tier,
        message: `Failed to create Python venv: ${venvRes.stderr.trim()}`,
      };
    }
    venvPython = getManagedPythonBin();
  }

  if (!venvPython) {
    return { ok: false, tier, message: 'Could not locate Python inside .venv after creation.' };
  }

  if (!opts.skipPip) {
    report('Installing agent-eta Python dependencies (numpy, xgboost, fastembed)...');
    const pipRes = await runSubprocess(
      venvPython,
      ['-m', 'pip', 'install', '-q', '-r', path.join(engineDir, 'requirements.txt')],
      { cwd: engineDir }
    );
    if (pipRes.code !== 0) {
      return {
        ok: false,
        tier,
        message: `pip install failed: ${pipRes.stderr.trim().slice(0, 240)}`,
      };
    }
  }

  // 3. Ensure weights exist ONLY for the selected tier (never downloads other models)
  const weightsDest = path.join(engineDir, entry.weightsRelPath);
  if (tier === 'lite') {
    if (!fs.existsSync(weightsDest)) {
      return {
        ok: false,
        tier,
        message: `Expected ${entry.weightsRelPath} inside agent-eta, but it was not found.`,
      };
    }
    setActiveModel('lite');
    report('lynxhorizon-1 lite is ready and set as your active model!');
    return {
      ok: true,
      tier,
      message: 'Installed lynxhorizon-1 lite (CPU, ~4 MB weights) and set as active model.',
    };
  }

  // Flash / Pro RWKV-7 tiers: download ONLY the requested single .pth file
  const config = loadModelConfig();
  const hfRepo =
    opts.hfRepo?.trim() ||
    process.env.LYNXPACE_HF_REPO?.trim() ||
    config.hfRepo ||
    DEFAULT_HF_REPO;
  const customFilename = opts.hfFilename?.trim();
  const hfFilename = customFilename || entry.hfFilename;

  if (opts.weightsPath) {
    const src = path.resolve(opts.weightsPath);
    if (!fs.existsSync(src)) {
      return { ok: false, tier, message: `Weights file not found: ${src}` };
    }
    fs.mkdirSync(path.dirname(weightsDest), { recursive: true });
    report(`Copying ${path.basename(src)} into agent-eta models/...`);
    fs.copyFileSync(src, weightsDest);
  } else if (!fs.existsSync(weightsDest) || Boolean(customFilename)) {
    const url = `https://huggingface.co/${hfRepo}/resolve/main/${hfFilename}`;
    report(`Downloading ${hfFilename} (${entry.downloadSize})...`);
    const dl = await downloadFileWithProgress(url, weightsDest, report);
    if (!dl.ok) {
      return {
        ok: false,
        tier,
        message: `Failed to download ${hfFilename} from ${hfRepo}: ${dl.error}`,
      };
    }
  } else {
    report(`${entry.hfFilename} is already downloaded; skipping download.`);
  }

  if (!opts.skipPip) {
    report(`Installing RWKV runtime (torch + rwkv) for ${entry.displayName}...`);
    const rwkvPip = await runSubprocess(
      venvPython,
      ['-m', 'pip', 'install', '-q', 'rwkv', 'torch'],
      { cwd: engineDir }
    );
    if (rwkvPip.code !== 0) {
      return {
        ok: false,
        tier,
        message: `Downloaded weights, but installing torch/rwkv failed: ${rwkvPip.stderr.trim().slice(0, 240)}`,
      };
    }
  }

  setActiveModel(tier, hfRepo !== DEFAULT_HF_REPO ? hfRepo : undefined);
  report(`${entry.displayName} is ready and set as your active model!`);
  return {
    ok: true,
    tier,
    message: `Installed ${entry.displayName} (${hfFilename} only) and set as active model.`,
  };
}

/**
 * Installs all three lynxhorizon-1 tiers (lite, flash, pro) sequentially,
 * then sets lite (recommended, best overall accuracy) as the active default.
 */
export async function installAllModels(
  opts: Omit<InstallModelOptions, 'hfFilename' | 'weightsPath'> = {}
): Promise<InstallModelResult> {
  const report = (msg: string) => opts.onProgress?.(msg);
  const tiers: readonly ModelTierId[] = ['lite', 'flash', 'pro'];

  for (let i = 0; i < tiers.length; i++) {
    const tier = tiers[i];
    report(`[${i + 1}/${tiers.length}] Installing lynxhorizon-1 ${tier}...`);
    const res = await installModel(tier, {
      hfRepo: opts.hfRepo,
      skipPip: i > 0 ? true : opts.skipPip,
      onProgress: report,
    });
    if (!res.ok) {
      return {
        ok: false,
        tier: 'all',
        message: `Stopped while installing ${tier}: ${res.message}`,
      };
    }
  }

  // Ensure RWKV runtime (torch + rwkv) is installed once for flash & pro
  if (!opts.skipPip) {
    const venvPython = getManagedPythonBin();
    if (venvPython) {
      report('Installing RWKV runtime (torch + rwkv) for flash & pro...');
      const rwkvPip = await runSubprocess(
        venvPython,
        ['-m', 'pip', 'install', '-q', 'rwkv', 'torch'],
        { cwd: getAgentEtaDir() }
      );
      if (rwkvPip.code !== 0) {
        return {
          ok: false,
          tier: 'all',
          message: `Downloaded all weights, but installing torch/rwkv failed: ${rwkvPip.stderr.trim().slice(0, 240)}`,
        };
      }
    }
  }

  setActiveModel('lite', opts.hfRepo && opts.hfRepo !== DEFAULT_HF_REPO ? opts.hfRepo : undefined);
  report('All 3 lynxhorizon-1 models installed! Active default set to lite.');
  return {
    ok: true,
    tier: 'all',
    message: 'Installed all 3 lynxhorizon-1 models (lite, flash, pro). Active default set to lite.',
  };
}
