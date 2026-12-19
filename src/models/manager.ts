import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type ModelTierId = 'lite' | 'flash' | 'pro';
export type ActiveModelSetting = ModelTierId | 'local';

export const AGENT_ETA_REPO_WEB = 'https://github.com/notnotnotnoone/agent-eta';
export const AGENT_ETA_REPO_GIT = 'https://github.com/notnotnotnoone/agent-eta.git';

export interface ModelCatalogEntry {
  id: ModelTierId;
  displayName: string;
  predictMode: 'lite' | 'rwkv-0.4b' | 'rwkv-1.5b';
  recommended: boolean;
  architecture: string;
  hardware: string;
  medianErrorSec: number;
  tokenMae: number;
  stepMae: number;
  summary: string;
  tradeoffNote: string;
  weightsRelPath: string;
  hfFilename: string;
  bundledInRepo: boolean;
}

export const MODEL_CATALOG: readonly ModelCatalogEntry[] = [
  {
    id: 'lite',
    displayName: 'lynxhorizon-1 lite',
    predictMode: 'lite',
    recommended: true,
    architecture: 'BGE-small embeddings + dual-head XGBoost (20/80 quantile)',
    hardware: 'CPU only (~4 MB weights + ~130 MB embedder)',
    medianErrorSec: 23.8,
    tokenMae: 4027.7,
    stepMae: 5.74,
    summary: 'Recommended for most tasks — lowest error, instant on laptop CPU.',
    tradeoffNote: 'Best overall accuracy on 5,104 held-out traces; bundled directly in agent-eta.',
    weightsRelPath: path.join('models', 'lite.json'),
    hfFilename: 'lite.json',
    bundledInRepo: true,
  },
  {
    id: 'flash',
    displayName: 'lynxhorizon-1 flash',
    predictMode: 'rwkv-0.4b',
    recommended: false,
    architecture: 'RWKV-7 0.4B LoRA (BlinkDL)',
    hardware: 'GPU recommended (~0.8 GB weights, requires torch + rwkv)',
    medianErrorSec: 25.0,
    tokenMae: 4512.7,
    stepMae: 8.15,
    summary: 'Optional smaller RWKV model (weights coming soon on Hugging Face).',
    tradeoffNote: 'Uses GPU/RAM for worse accuracy than Lite — optional for experimentation.',
    weightsRelPath: path.join('models', 'rwkv-0.4b.pth'),
    hfFilename: 'rwkv-0.4b.pth',
    bundledInRepo: false,
  },
  {
    id: 'pro',
    displayName: 'lynxhorizon-1 pro',
    predictMode: 'rwkv-1.5b',
    recommended: false,
    architecture: 'RWKV-7 1.5B LoRA (BlinkDL)',
    hardware: 'GPU recommended (~3.0 GB weights, ~100x compute vs Lite)',
    medianErrorSec: 27.4,
    tokenMae: 4072.6,
    stepMae: 6.57,
    summary: 'Optional flagship RWKV model (weights coming soon on Hugging Face).',
    tradeoffNote: 'Slightly better on early-stage turns, but worse overall than Lite relative to VRAM cost.',
    weightsRelPath: path.join('models', 'rwkv-1.5b.pth'),
    hfFilename: 'rwkv-1.5b.pth',
    bundledInRepo: false,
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
  weightsPath?: string;
  skipPip?: boolean;
  onProgress?: (message: string) => void;
}

export interface InstallModelResult {
  ok: boolean;
  tier: ModelTierId;
  message: string;
  needsWeightsUrl?: boolean;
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
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<ModelConfig>;
    const valid = new Set<ActiveModelSetting>(['lite', 'flash', 'pro', 'local']);
    const activeModel: ActiveModelSetting =
      parsed.activeModel && valid.has(parsed.activeModel)
        ? parsed.activeModel
        : 'lite';
    return {
      activeModel,
      hfRepo: typeof parsed.hfRepo === 'string' && parsed.hfRepo.trim() ? parsed.hfRepo.trim() : undefined,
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

function runSubprocess(
  command: string,
  args: string[],
  opts: { cwd?: string; onLine?: (line: string) => void } = {}
): Promise<{ code: number; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd: opts.cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => {
      const lines = chunk.toString('utf8').split(/\r?\n/).filter(Boolean);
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
      resolve({ code: -1, stderr: err.message });
    });
    child.on('close', (code) => {
      resolve({ code: code ?? -1, stderr });
    });
  });
}

async function findSystemPython(): Promise<string | null> {
  const candidates =
    process.platform === 'win32'
      ? ['python', 'python3', 'py']
      : ['python3', 'python'];
  for (const bin of candidates) {
    const res = await runSubprocess(bin, ['--version']);
    if (res.code === 0) return bin;
  }
  return null;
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
            onProgress?.(`Downloading weights: ${mb}/${totalMb} MB (${pct}%)`);
          } else {
            onProgress?.(`Downloading weights: ${mb} MB...`);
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

  // 1. Clone or update notnotnotnoone/agent-eta
  if (!fs.existsSync(getManagedPredictScript())) {
    report(`Cloning agent-eta from ${AGENT_ETA_REPO_WEB}...`);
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

  // 2. Create Python venv and install requirements
  let venvPython = getManagedPythonBin();
  if (!venvPython) {
    const sysPython = await findSystemPython();
    if (!sysPython) {
      return {
        ok: false,
        tier,
        message: 'Python 3.11+ was not found on PATH. Install Python 3.11+ and retry.',
      };
    }
    report('Creating isolated Python virtual environment...');
    const venvRes = await runSubprocess(sysPython, ['-m', 'venv', getManagedVenvDir()]);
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

  // 3. Ensure weights exist for the selected tier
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
      message: 'Installed lynxhorizon-1 lite (CPU, recommended) and set as active model.',
    };
  }

  // Flash / Pro RWKV-7 tiers
  const config = loadModelConfig();
  const hfRepo = opts.hfRepo?.trim() || process.env.LYNXPACE_HF_REPO?.trim() || config.hfRepo;

  if (opts.weightsPath) {
    const src = path.resolve(opts.weightsPath);
    if (!fs.existsSync(src)) {
      return { ok: false, tier, message: `Weights file not found: ${src}` };
    }
    fs.mkdirSync(path.dirname(weightsDest), { recursive: true });
    report(`Copying ${path.basename(src)} into agent-eta models/...`);
    fs.copyFileSync(src, weightsDest);
  } else if (!fs.existsSync(weightsDest)) {
    if (!hfRepo) {
      return {
        ok: false,
        tier,
        needsWeightsUrl: true,
        message: `${entry.displayName} weights aren't published on Hugging Face yet. Once published, run: lynxpace models install ${tier} --hf-repo <user/repo> (or --weights path/to/${entry.hfFilename}). Tip: lynxhorizon-1 lite is already available and beats ${tier} overall on CPU.`,
      };
    }
    const url = `https://huggingface.co/${hfRepo}/resolve/main/${entry.hfFilename}`;
    report(`Downloading ${entry.displayName} from huggingface.co/${hfRepo}...`);
    const dl = await downloadFileWithProgress(url, weightsDest, report);
    if (!dl.ok) {
      return {
        ok: false,
        tier,
        message: `Failed to download ${entry.hfFilename} from ${hfRepo}: ${dl.error}`,
      };
    }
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

  setActiveModel(tier, hfRepo);
  report(`${entry.displayName} is ready and set as your active model!`);
  return {
    ok: true,
    tier,
    message: `Installed ${entry.displayName} and set as active model.`,
  };
}
