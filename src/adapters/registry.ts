import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ToolId } from '../types.js';
import { AntigravityAdapter } from './antigravity.js';
import { ClaudeCodeAdapter } from './claudeCode.js';
import { CodexAdapter } from './codex.js';
import { CursorAdapter } from './cursor.js';
import { GeminiCliAdapter } from './geminiCli.js';
import type { LogAdapter } from './types.js';

export const ALL_ADAPTERS: readonly LogAdapter[] = [
  new AntigravityAdapter(),
  new CodexAdapter(),
  new ClaudeCodeAdapter(),
  new GeminiCliAdapter(),
  new CursorAdapter(),
];

export interface DiscoveredFile {
  adapter: LogAdapter;
  filePath: string;
  mtimeMs: number;
}

export function findMatchingAdapter(
  filePath: string,
  adapters: readonly LogAdapter[] = ALL_ADAPTERS
): LogAdapter | null {
  for (const adapter of adapters) {
    if (adapter.matchesFile(filePath)) return adapter;
  }
  return null;
}

function walkDirSafe(
  dir: string,
  out: Array<{ filePath: string; mtimeMs: number }>,
  maxDepth = 8,
  depth = 0
): void {
  if (depth > maxDepth) return;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDirSafe(full, out, maxDepth, depth + 1);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.jsonl')) {
      try {
        const stat = fs.statSync(full);
        out.push({ filePath: full, mtimeMs: stat.mtimeMs });
      } catch {
        // Skip unreadable files
      }
    }
  }
}

export function discoverFilesForAdapter(
  adapter: LogAdapter,
  homeDir: string = os.homedir(),
  limit?: number
): DiscoveredFile[] {
  const raw: Array<{ filePath: string; mtimeMs: number }> = [];
  for (const root of adapter.getSearchRoots(homeDir)) {
    if (!fs.existsSync(root)) continue;
    walkDirSafe(root, raw);
  }
  const matched = raw
    .filter((f) => adapter.matchesFile(f.filePath))
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  const sliced = typeof limit === 'number' ? matched.slice(0, limit) : matched;
  return sliced.map((f) => ({ adapter, filePath: f.filePath, mtimeMs: f.mtimeMs }));
}

export function detectInstalledTools(
  adapters: readonly LogAdapter[] = ALL_ADAPTERS,
  homeDir: string = os.homedir()
): ToolId[] {
  const detected: ToolId[] = [];
  for (const adapter of adapters) {
    if (adapter.getSearchRoots(homeDir).some((r) => fs.existsSync(r))) {
      detected.push(adapter.tool);
    }
  }
  return detected;
}
