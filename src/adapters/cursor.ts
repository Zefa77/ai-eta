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

export class CursorAdapter implements LogAdapter {
  readonly tool = 'cursor' as const;
  readonly displayName = 'Cursor';

  getSearchRoots(homeDir: string): string[] {
    return [path.join(homeDir, '.cursor', 'projects')];
  }

  matchesFile(filePath: string): boolean {
    const norm = normalizePath(filePath);
    return norm.includes('/agent-transcripts/') && norm.endsWith('.jsonl');
  }

  deriveSessionId(filePath: string): string {
    return path.basename(filePath, '.jsonl');
  }

  parseLine(line: string, ctx: ParseContext): AdapterEvent[] {
    const obj = safeJsonParse(line);
    if (!obj) return [];

    const ts = parseTimestampMs(
      obj.timestamp ?? obj.createdAt,
      ctx.fallbackTimestampMs
    );
    if (typeof obj.model === 'string' && obj.model) {
      ctx.lastKnownModel = obj.model;
    }
    const repo = extractRepoName(obj.workspace ?? obj.cwd);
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
          turnId: `cu-${ctx.turnCounter}`,
          timestampMs: ts,
          chatName: ctx.lastKnownChatName,
          model: ctx.lastKnownModel,
          repoName: ctx.lastKnownRepo,
          promptSummary: prompt ?? 'Running Cursor agent',
        },
      ];
    }

    if (role === 'assistant') {
      const events: AdapterEvent[] = [];

      if (obj.status === 'waiting_for_user') {
        events.push({
          type: 'waiting_for_user',
          tool: this.tool,
          sessionId: ctx.sessionId,
          timestampMs: ts,
          model: ctx.lastKnownModel,
          chatName: ctx.lastKnownChatName,
          repoName: ctx.lastKnownRepo,
          reason: shortenText(obj.reason, 64) ?? 'Waiting for user approval',
        });
        return events;
      }

      if (Array.isArray(obj.todos)) {
        const todos = obj.todos as Array<Record<string, unknown>>;
        const completed = todos.filter(
          (t) => t.status === 'completed' || t.done === true
        ).length;
        const active = todos.find((t) => t.status === 'in_progress');
        events.push({
          type: 'step_progress',
          tool: this.tool,
          sessionId: ctx.sessionId,
          timestampMs: ts,
          model: ctx.lastKnownModel,
          chatName: ctx.lastKnownChatName,
          repoName: ctx.lastKnownRepo,
          completed,
          total: Math.max(1, todos.length),
          currentStepLabel:
            typeof active?.title === 'string' ? active.title : undefined,
        });
      }

      const calls = Array.isArray(obj.tool_calls)
        ? (obj.tool_calls as Array<Record<string, unknown>>)
        : obj.toolCall && typeof obj.toolCall === 'object'
          ? [obj.toolCall as Record<string, unknown>]
          : [];

      for (const tc of calls) {
        const name = typeof tc.name === 'string' ? tc.name : 'tool';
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

      if (
        (obj.status === 'completed' || (calls.length === 0 && obj.content)) &&
        ctx.activeTurnOpen
      ) {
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
