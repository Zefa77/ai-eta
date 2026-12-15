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

export class CodexAdapter implements LogAdapter {
  readonly tool = 'codex' as const;
  readonly displayName = 'Codex CLI';

  getSearchRoots(homeDir: string): string[] {
    return [path.join(homeDir, '.codex', 'sessions')];
  }

  matchesFile(filePath: string): boolean {
    const norm = normalizePath(filePath);
    return norm.includes('/.codex/sessions/') && norm.endsWith('.jsonl');
  }

  deriveSessionId(filePath: string): string {
    return path.basename(filePath, '.jsonl');
  }

  parseLine(line: string, ctx: ParseContext): AdapterEvent[] {
    const obj = safeJsonParse(line);
    if (!obj) return [];

    const ts = parseTimestampMs(obj.timestamp, ctx.fallbackTimestampMs);
    const type = String(obj.type ?? '');
    const payload =
      obj.payload && typeof obj.payload === 'object'
        ? (obj.payload as Record<string, unknown>)
        : {};

    if (type === 'session_meta' || type === 'turn_context') {
      const model =
        typeof payload.model === 'string'
          ? payload.model
          : typeof payload.model_name === 'string'
            ? payload.model_name
            : undefined;
      if (model) ctx.lastKnownModel = model;
      const repo = extractRepoName(payload.cwd);
      if (repo) ctx.lastKnownRepo = repo;
      return [];
    }

    if (type === 'event_msg') {
      const evtType = String(payload.type ?? '');
      if (evtType === 'task_started' || evtType === 'user_message') {
        const prompt = shortenText(payload.message ?? payload.text);
        if (!ctx.lastKnownChatName && prompt) {
          ctx.lastKnownChatName = prompt;
        }
        ctx.turnCounter += 1;
        ctx.activeTurnOpen = true;
        return [
          {
            type: 'turn_started',
            tool: this.tool,
            sessionId: ctx.sessionId,
            turnId: `cx-${ctx.turnCounter}`,
            timestampMs: ts,
            chatName: ctx.lastKnownChatName,
            model: ctx.lastKnownModel,
            repoName: ctx.lastKnownRepo,
            promptSummary: prompt ?? 'Running Codex task',
          },
        ];
      }

      if (evtType === 'task_complete' || evtType === 'turn_aborted') {
        if (!ctx.activeTurnOpen) return [];
        ctx.activeTurnOpen = false;
        return [
          {
            type: 'turn_finished',
            tool: this.tool,
            sessionId: ctx.sessionId,
            timestampMs: ts,
            model: ctx.lastKnownModel,
            chatName: ctx.lastKnownChatName,
            repoName: ctx.lastKnownRepo,
          },
        ];
      }

      if (evtType === 'agent_reasoning') {
        return [
          {
            type: 'phase_activity',
            tool: this.tool,
            sessionId: ctx.sessionId,
            timestampMs: ts,
            model: ctx.lastKnownModel,
            chatName: ctx.lastKnownChatName,
            repoName: ctx.lastKnownRepo,
            phase: 'thinking',
            taskLabel: shortenText(payload.text, 64) ?? 'Thinking through plan',
          },
        ];
      }
    }

    if (type === 'response_item') {
      const itemType = String(payload.type ?? '');
      if (itemType === 'function_call' || itemType === 'custom_tool_call') {
        const name = typeof payload.name === 'string' ? payload.name : 'tool';
        if (name === 'request_user_input' || name === 'ask_user') {
          return [
            {
              type: 'waiting_for_user',
              tool: this.tool,
              sessionId: ctx.sessionId,
              timestampMs: ts,
              model: ctx.lastKnownModel,
              chatName: ctx.lastKnownChatName,
              repoName: ctx.lastKnownRepo,
              reason: 'Waiting for user input',
            },
          ];
        }
        return [
          {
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
          },
        ];
      }
    }

    return [];
  }
}
