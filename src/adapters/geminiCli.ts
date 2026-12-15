import path from 'node:path';
import { classifyPhase, formatTaskLabel } from '../engine/phaseClassifier.js';
import type { AdapterEvent } from '../types.js';
import {
  extractRepoName,
  normalizePath,
  parseTimestampMs,
  safeJsonParse,
  shortenText,
  type LogAdapter,
  type ParseContext,
} from './types.js';

export class GeminiCliAdapter implements LogAdapter {
  readonly tool = 'gemini-cli' as const;
  readonly displayName = 'Gemini CLI';

  getSearchRoots(homeDir: string): string[] {
    return [path.join(homeDir, '.gemini', 'tmp')];
  }

  matchesFile(filePath: string): boolean {
    const norm = normalizePath(filePath);
    return norm.includes('/chats/') && norm.endsWith('.jsonl');
  }

  deriveSessionId(filePath: string): string {
    return path.basename(filePath, '.jsonl');
  }

  parseLine(line: string, ctx: ParseContext): AdapterEvent[] {
    const obj = safeJsonParse(line);
    if (!obj) return [];

    const ts = parseTimestampMs(
      obj.timestamp ?? obj.createdAt ?? obj.time,
      ctx.fallbackTimestampMs
    );
    if (typeof obj.model === 'string' && obj.model) {
      ctx.lastKnownModel = obj.model;
    }
    const repo = extractRepoName(obj.cwd ?? obj.workspace);
    if (repo) ctx.lastKnownRepo = repo;

    const role = String(obj.role ?? obj.type ?? '').toLowerCase();

    if (role === 'user') {
      const prompt = shortenText(obj.content ?? obj.text);
      if (!ctx.lastKnownChatName && prompt) ctx.lastKnownChatName = prompt;
      ctx.turnCounter += 1;
      ctx.activeTurnOpen = true;
      return [
        {
          type: 'turn_started',
          tool: this.tool,
          sessionId: ctx.sessionId,
          turnId: `gm-${ctx.turnCounter}`,
          timestampMs: ts,
          chatName: ctx.lastKnownChatName,
          model: ctx.lastKnownModel,
          repoName: ctx.lastKnownRepo,
          promptSummary: prompt ?? 'Running Gemini CLI prompt',
        },
      ];
    }

    if (role === 'model' || role === 'gemini' || role === 'assistant') {
      const calls = Array.isArray(obj.toolCalls)
        ? (obj.toolCalls as Array<Record<string, unknown>>)
        : Array.isArray(obj.functionCalls)
          ? (obj.functionCalls as Array<Record<string, unknown>>)
          : [];

      const events: AdapterEvent[] = [];

      if (typeof obj.thought === 'string' && obj.thought.trim().length > 0) {
        events.push({
          type: 'phase_activity',
          tool: this.tool,
          sessionId: ctx.sessionId,
          timestampMs: ts,
          model: ctx.lastKnownModel,
          chatName: ctx.lastKnownChatName,
          repoName: ctx.lastKnownRepo,
          phase: 'thinking',
          taskLabel: shortenText(obj.thought, 64) ?? 'Thinking',
        });
      }

      for (const tc of calls) {
        const name = typeof tc.name === 'string' ? tc.name : 'tool';
        if (name === 'ask_user' || name === 'confirm') {
          events.push({
            type: 'waiting_for_user',
            tool: this.tool,
            sessionId: ctx.sessionId,
            timestampMs: ts,
            model: ctx.lastKnownModel,
            chatName: ctx.lastKnownChatName,
            repoName: ctx.lastKnownRepo,
            reason: 'Waiting for confirmation',
          });
          continue;
        }
        events.push({
          type: 'phase_activity',
          tool: this.tool,
          sessionId: ctx.sessionId,
          timestampMs: ts,
          model: ctx.lastKnownModel,
          chatName: ctx.lastKnownChatName,
          repoName: ctx.lastKnownRepo,
          phase: classifyPhase(name),
          taskLabel: formatTaskLabel(name),
          toolCallName: name,
          isToolCall: true,
        });
      }

      if (calls.length === 0 && (obj.done === true || obj.content || obj.text) && ctx.activeTurnOpen) {
        ctx.activeTurnOpen = false;
        events.push({
          type: 'turn_finished',
          tool: this.tool,
          sessionId: ctx.sessionId,
          timestampMs: ts,
          model: ctx.lastKnownModel,
          chatName: ctx.lastKnownChatName,
          repoName: ctx.lastKnownRepo,
        });
      }

      return events;
    }

    return [];
  }
}
