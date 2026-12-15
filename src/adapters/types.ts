import path from 'node:path';
import type { AdapterEvent, ToolId } from '../types.js';

export interface ParseContext {
  filePath: string;
  sessionId: string;
  fallbackTimestampMs: number;
  lastKnownModel?: string;
  lastKnownRepo?: string;
  lastKnownChatName?: string;
  turnCounter: number;
  activeTurnOpen: boolean;
}

export interface LogAdapter {
  readonly tool: ToolId;
  readonly displayName: string;
  getSearchRoots(homeDir: string): string[];
  matchesFile(filePath: string): boolean;
  deriveSessionId(filePath: string): string;
  parseLine(line: string, ctx: ParseContext): AdapterEvent[];
}

export function safeJsonParse(line: string): Record<string, unknown> | null {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.startsWith('{')) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export function parseTimestampMs(
  raw: unknown,
  fallbackMs: number
): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    // Handle seconds vs milliseconds epoch
    return raw < 10_000_000_000 ? Math.round(raw * 1000) : Math.round(raw);
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return fallbackMs;
}

export function extractRepoName(rawPath?: unknown): string | undefined {
  if (typeof rawPath !== 'string' || rawPath.trim().length === 0) {
    return undefined;
  }
  const normalized = rawPath.replace(/\\/g, '/').replace(/\/+$/, '');
  const base = path.posix.basename(normalized);
  return base && base !== '.' && base !== '/' ? base : undefined;
}

export function shortenText(raw: unknown, maxLen = 72): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const singleLine = raw.replace(/\s+/g, ' ').trim();
  if (!singleLine) return undefined;
  return singleLine.length > maxLen
    ? `${singleLine.slice(0, maxLen - 1)}…`
    : singleLine;
}

export function normalizePath(p: string): string {
  return p.replace(/\\/g, '/').toLowerCase();
}
