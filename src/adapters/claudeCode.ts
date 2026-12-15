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

export class ClaudeCodeAdapter implements LogAdapter {
  readonly tool = 'claude-code' as const;
  readonly displayName = 'Claude Code';

  getSearchRoots(homeDir: string): string[] {
    return [path.join(homeDir, '.claude', 'projects')];
  }

  matchesFile(filePath: string): boolean {
    const norm = normalizePath(filePath);
    return norm.includes('/.claude/projects/') && norm.endsWith('.jsonl');
  }

  deriveSessionId(filePath: string): string {
    return path.basename(filePath, '.jsonl');
  }

  parseLine(line: string, ctx: ParseContext): AdapterEvent[] {
    const obj = safeJsonParse(line);
    if (!obj) return [];

    const ts = parseTimestampMs(obj.timestamp, ctx.fallbackTimestampMs);
    const repo = extractRepoName(obj.cwd);
    if (repo) ctx.lastKnownRepo = repo;

    const msg =
      obj.message && typeof obj.message === 'object'
        ? (obj.message as Record<string, unknown>)
        : {};
    if (typeof msg.model === 'string' && msg.model) {
      ctx.lastKnownModel = msg.model;
    }

    const type = String(obj.type ?? msg.role ?? '').toLowerCase();

    if (type === 'user') {
      // Tool result messages are also role:'user' in Claude Code; skip them as new turns
      const content = msg.content;
      if (Array.isArray(content)) {
        const isToolResult = content.some(
          (block) =>
            block &&
            typeof block === 'object' &&
            (block as Record<string, unknown>).type === 'tool_result'
        );
        if (isToolResult) return [];
      }
      const prompt =
        typeof content === 'string'
          ? shortenText(content)
          : shortenText(obj.summary);
      if (!ctx.lastKnownChatName && prompt) ctx.lastKnownChatName = prompt;
      ctx.turnCounter += 1;
      ctx.activeTurnOpen = true;
      return [
        {
          type: 'turn_started',
          tool: this.tool,
          sessionId: ctx.sessionId,
          turnId: `cc-${ctx.turnCounter}`,
          timestampMs: ts,
          chatName: ctx.lastKnownChatName,
          model: ctx.lastKnownModel,
          repoName: ctx.lastKnownRepo,
          promptSummary: prompt ?? 'Running Claude Code turn',
        },
      ];
    }

    if (type === 'assistant') {
      const blocks = Array.isArray(msg.content)
        ? (msg.content as Array<Record<string, unknown>>)
        : [];
      const events: AdapterEvent[] = [];
      let sawToolUse = false;

      for (const block of blocks) {
        const bType = String(block.type ?? '');
        if (bType === 'thinking') {
          events.push({
            type: 'phase_activity',
            tool: this.tool,
            sessionId: ctx.sessionId,
            timestampMs: ts,
            model: ctx.lastKnownModel,
            chatName: ctx.lastKnownChatName,
            repoName: ctx.lastKnownRepo,
            phase: 'thinking',
            taskLabel: shortenText(block.thinking, 64) ?? 'Thinking',
          });
        } else if (bType === 'tool_use') {
          sawToolUse = true;
          const name = typeof block.name === 'string' ? block.name : 'tool';
          const input =
            block.input && typeof block.input === 'object'
              ? (block.input as Record<string, unknown>)
              : {};

          if (name === 'AskUserQuestion') {
            events.push({
              type: 'waiting_for_user',
              tool: this.tool,
              sessionId: ctx.sessionId,
              timestampMs: ts,
              model: ctx.lastKnownModel,
              chatName: ctx.lastKnownChatName,
              repoName: ctx.lastKnownRepo,
              reason: 'Waiting for your answer',
            });
            continue;
          }

          if (name === 'TodoWrite' && Array.isArray(input.todos)) {
            const todos = input.todos as Array<Record<string, unknown>>;
            const completed = todos.filter((t) => t.status === 'completed').length;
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
                typeof active?.content === 'string' ? active.content : undefined,
            });
            continue;
          }

          const detail =
            (typeof input.file_path === 'string' && path.basename(input.file_path)) ||
            (typeof input.command === 'string' && shortenText(input.command, 48)) ||
            undefined;

          events.push({
            type: 'phase_activity',
            tool: this.tool,
            sessionId: ctx.sessionId,
            timestampMs: ts,
            model: ctx.lastKnownModel,
            chatName: ctx.lastKnownChatName,
            repoName: ctx.lastKnownRepo,
            phase: classifyPhase(name, detail),
            taskLabel: formatTaskLabel(name, detail),
            toolCallName: name,
            isToolCall: true,
          });
        }
      }

      if (msg.stop_reason === 'end_turn' && !sawToolUse && ctx.activeTurnOpen) {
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
