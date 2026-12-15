import path from 'node:path';
import { classifyPhase, formatTaskLabel } from '../engine/phaseClassifier.js';
import type { AdapterEvent } from '../types.js';
import {
  normalizePath,
  parseTimestampMs,
  safeJsonParse,
  shortenText,
  type LogAdapter,
  type ParseContext,
} from './types.js';

export class AntigravityAdapter implements LogAdapter {
  readonly tool = 'antigravity' as const;
  readonly displayName = 'Antigravity';

  getSearchRoots(homeDir: string): string[] {
    return [path.join(homeDir, '.gemini', 'antigravity', 'brain')];
  }

  matchesFile(filePath: string): boolean {
    const norm = normalizePath(filePath);
    return norm.endsWith('/.system_generated/logs/transcript.jsonl');
  }

  deriveSessionId(filePath: string): string {
    const norm = filePath.replace(/\\/g, '/');
    const parts = norm.split('/');
    const brainIdx = parts.lastIndexOf('brain');
    if (brainIdx >= 0 && parts[brainIdx + 1]) {
      return parts[brainIdx + 1];
    }
    return path.basename(path.dirname(filePath));
  }

  parseLine(line: string, ctx: ParseContext): AdapterEvent[] {
    const obj = safeJsonParse(line);
    if (!obj) return [];

    const ts = parseTimestampMs(obj.created_at ?? obj.timestamp, ctx.fallbackTimestampMs);
    const source = String(obj.source ?? '').toUpperCase();
    const type = String(obj.type ?? '').toUpperCase();
    const model = typeof obj.model === 'string' && obj.model ? obj.model : ctx.lastKnownModel;
    if (model) ctx.lastKnownModel = model;

    const events: AdapterEvent[] = [];

    // New user prompt starts a turn
    if (source === 'USER' || type === 'USER_INPUT' || type === 'USER_MESSAGE') {
      const prompt = shortenText(obj.content ?? obj.text);
      if (!ctx.lastKnownChatName && prompt) {
        ctx.lastKnownChatName = prompt;
      }
      ctx.turnCounter += 1;
      ctx.activeTurnOpen = true;
      events.push({
        type: 'turn_started',
        tool: this.tool,
        sessionId: ctx.sessionId,
        turnId: `ag-${ctx.turnCounter}`,
        timestampMs: ts,
        chatName: ctx.lastKnownChatName,
        model: ctx.lastKnownModel,
        repoName: ctx.lastKnownRepo,
        promptSummary: prompt ?? 'Processing user request',
      });
      return events;
    }

    if (source === 'MODEL' && type === 'PLANNER_RESPONSE') {
      const toolCalls = Array.isArray(obj.tool_calls)
        ? (obj.tool_calls as Array<Record<string, unknown>>)
        : [];

      if (toolCalls.length === 0) {
        if (typeof obj.thinking === 'string' && obj.thinking.trim().length > 0 && !obj.content) {
          events.push({
            type: 'phase_activity',
            tool: this.tool,
            sessionId: ctx.sessionId,
            timestampMs: ts,
            model: ctx.lastKnownModel,
            chatName: ctx.lastKnownChatName,
            phase: 'thinking',
            taskLabel: shortenText(obj.thinking, 64) ?? 'Reasoning through response',
          });
        } else if (ctx.activeTurnOpen) {
          // Final text reply with no tool calls completes the turn
          ctx.activeTurnOpen = false;
          events.push({
            type: 'turn_finished',
            tool: this.tool,
            sessionId: ctx.sessionId,
            timestampMs: ts,
            model: ctx.lastKnownModel,
            chatName: ctx.lastKnownChatName,
          });
        }
        return events;
      }

      for (const tc of toolCalls) {
        const toolName = typeof tc.name === 'string' ? tc.name : '';
        const args = (tc.args && typeof tc.args === 'object'
          ? (tc.args as Record<string, unknown>)
          : {}) as Record<string, unknown>;

        if (toolName === 'ask_question') {
          events.push({
            type: 'waiting_for_user',
            tool: this.tool,
            sessionId: ctx.sessionId,
            timestampMs: ts,
            model: ctx.lastKnownModel,
            chatName: ctx.lastKnownChatName,
            reason: 'Waiting for your answer',
          });
          continue;
        }

        if (toolName === 'update_steps' && Array.isArray(args.steps)) {
          const steps = args.steps as Array<Record<string, unknown>>;
          const doneCount = steps.filter((s) => s.status === 'done').length;
          const active = steps.find((s) => s.status === 'in_progress');
          events.push({
            type: 'step_progress',
            tool: this.tool,
            sessionId: ctx.sessionId,
            timestampMs: ts,
            model: ctx.lastKnownModel,
            chatName: ctx.lastKnownChatName,
            completed: doneCount,
            total: Math.max(1, steps.length),
            currentStepLabel:
              typeof active?.title === 'string' ? active.title : undefined,
          });
          continue;
        }

        const detail =
          (typeof args.toolSummary === 'string' && args.toolSummary) ||
          (typeof args.focus === 'string' && args.focus) ||
          (typeof args.Path === 'string' && path.basename(args.Path)) ||
          (typeof args.CommandLine === 'string' && shortenText(args.CommandLine, 48)) ||
          undefined;

        events.push({
          type: 'phase_activity',
          tool: this.tool,
          sessionId: ctx.sessionId,
          timestampMs: ts,
          model: ctx.lastKnownModel,
          chatName: ctx.lastKnownChatName,
          phase: classifyPhase(toolName, detail),
          taskLabel: formatTaskLabel(toolName, detail),
          toolCallName: toolName,
          isToolCall: true,
        });
      }
    }

    return events;
  }
}
