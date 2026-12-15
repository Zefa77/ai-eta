import type { Phase } from '../types.js';

const COMMAND_PATTERN =
  /(run_command|shell|bash|exec|terminal|command|pytest|vitest|npm|cargo|git|build|test|lint)/i;
const CODING_PATTERN =
  /(write_file|edit_file|apply_patch|patch|replace|create_file|multi_replace|insert|update_file|notebook_edit)/i;
const READING_PATTERN =
  /(read_file|view_file|grep|search|glob|find|list_dir|ls|cat|inspect|web_search|fetch|browse|outline)/i;

export function classifyPhase(toolName?: string, detail?: string): Phase {
  const tool = (toolName ?? '').trim();
  if (tool) {
    if (COMMAND_PATTERN.test(tool)) return 'commands';
    if (CODING_PATTERN.test(tool)) return 'coding';
    if (READING_PATTERN.test(tool)) return 'reading';
  }
  const text = (detail ?? '').trim();
  if (!text) return 'thinking';
  if (COMMAND_PATTERN.test(text)) return 'commands';
  if (CODING_PATTERN.test(text)) return 'coding';
  if (READING_PATTERN.test(text)) return 'reading';
  return 'thinking';
}

export function formatTaskLabel(toolName?: string, detail?: string): string {
  if (detail && detail.trim().length > 0) {
    return detail.trim().slice(0, 96);
  }
  if (!toolName) return 'Reasoning through next step';
  const cleaned = toolName.replace(/[_-]+/g, ' ').trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}
