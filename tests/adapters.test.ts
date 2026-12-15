import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AntigravityAdapter } from '../src/adapters/antigravity.js';
import { CodexAdapter } from '../src/adapters/codex.js';
import { ClaudeCodeAdapter } from '../src/adapters/claudeCode.js';
import { GeminiCliAdapter } from '../src/adapters/geminiCli.js';
import { CursorAdapter } from '../src/adapters/cursor.js';
import { IncrementalJsonlReader } from '../src/adapters/jsonlReader.js';
import { runBackfill } from '../src/adapters/backfill.js';
import { SqliteEtaStore } from '../src/store/sqliteStore.js';
import type { ParseContext } from '../src/adapters/types.js';

function makeCtx(filePath: string, sessionId: string): ParseContext {
  return {
    filePath,
    sessionId,
    fallbackTimestampMs: 1_765_000_000_000,
    turnCounter: 0,
    activeTurnOpen: false,
  };
}

describe('5 AI tool log adapters', () => {
  it('AntigravityAdapter parses user input, steps, tool calls, waiting, and completion', () => {
    const adapter = new AntigravityAdapter();
    const fp = 'C:\\Users\\dev\\.gemini\\antigravity\\brain\\conv-1\\.system_generated\\logs\\transcript.jsonl';
    assert.equal(adapter.matchesFile(fp), true);
    assert.equal(adapter.deriveSessionId(fp), 'conv-1');

    const ctx = makeCtx(fp, 'conv-1');
    const lines = [
      JSON.stringify({ source: 'USER', type: 'USER_INPUT', created_at: '2026-12-15T10:00:00Z', content: 'Build ETA engine' }),
      JSON.stringify({
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-15T10:00:15Z',
        model: 'gemini-4-neon-medium',
        tool_calls: [
          { name: 'update_steps', args: { steps: [{ title: 'Store', status: 'done' }, { title: 'Engine', status: 'in_progress' }] } },
          { name: 'edit_file', args: { Path: 'src/engine/estimator.ts' } },
        ],
      }),
      JSON.stringify({
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-15T10:00:40Z',
        model: 'gemini-4-neon-medium',
        tool_calls: [{ name: 'ask_question', args: {} }],
      }),
      JSON.stringify({
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-15T10:01:30Z',
        model: 'gemini-4-neon-medium',
        content: 'All done!',
      }),
    ];

    const events = lines.flatMap((l) => adapter.parseLine(l, ctx));
    assert.deepEqual(
      events.map((e) => e.type),
      ['turn_started', 'step_progress', 'phase_activity', 'waiting_for_user', 'turn_finished']
    );
  });

  it('CodexAdapter parses session_meta, task_started, function_call, and task_complete', () => {
    const adapter = new CodexAdapter();
    const fp = '/home/dev/.codex/sessions/2026/12/15/rollout-123.jsonl';
    assert.equal(adapter.matchesFile(fp), true);

    const ctx = makeCtx(fp, 'rollout-123');
    const lines = [
      JSON.stringify({ timestamp: '2026-12-15T10:00:00Z', type: 'session_meta', payload: { model: 'gpt-6', cwd: 'C:\\proj\\ai-eta' } }),
      JSON.stringify({ timestamp: '2026-12-15T10:00:01Z', type: 'event_msg', payload: { type: 'task_started', message: 'Fix watcher' } }),
      JSON.stringify({ timestamp: '2026-12-15T10:00:20Z', type: 'response_item', payload: { type: 'function_call', name: 'exec' } }),
      JSON.stringify({ timestamp: '2026-12-15T10:01:05Z', type: 'event_msg', payload: { type: 'task_complete' } }),
    ];

    const events = lines.flatMap((l) => adapter.parseLine(l, ctx));
    assert.deepEqual(
      events.map((e) => e.type),
      ['turn_started', 'phase_activity', 'turn_finished']
    );
    assert.equal(events[0].model, 'gpt-6');
    assert.equal(events[0].repoName, 'ai-eta');
  });

  it('ClaudeCodeAdapter parses user turn, TodoWrite steps, tool_use, and end_turn', () => {
    const adapter = new ClaudeCodeAdapter();
    const fp = '/home/dev/.claude/projects/ai-eta/session-1.jsonl';
    assert.equal(adapter.matchesFile(fp), true);

    const ctx = makeCtx(fp, 'session-1');
    const lines = [
      JSON.stringify({ type: 'user', timestamp: '2026-12-15T10:00:00Z', cwd: '/repo/ai-eta', message: { role: 'user', content: 'Refactor HUD' } }),
      JSON.stringify({
        type: 'assistant',
        timestamp: '2026-12-15T10:00:10Z',
        message: {
          role: 'assistant',
          model: 'claude-sonnet-4-5',
          content: [
            { type: 'tool_use', name: 'TodoWrite', input: { todos: [{ content: 'Render bar', status: 'in_progress' }] } },
            { type: 'tool_use', name: 'Edit', input: { file_path: 'src/tui/hud.ts' } },
          ],
        },
      }),
      JSON.stringify({
        type: 'assistant',
        timestamp: '2026-12-15T10:01:00Z',
        message: { role: 'assistant', model: 'claude-sonnet-4-5', stop_reason: 'end_turn', content: [{ type: 'text', text: 'Done' }] },
      }),
    ];

    const events = lines.flatMap((l) => adapter.parseLine(l, ctx));
    assert.deepEqual(
      events.map((e) => e.type),
      ['turn_started', 'step_progress', 'phase_activity', 'turn_finished']
    );
  });

  it('GeminiCliAdapter and CursorAdapter parse turns, tools, and completion cleanly', () => {
    const gemini = new GeminiCliAdapter();
    const gCtx = makeCtx('/home/dev/.gemini/tmp/abc/chats/c1.jsonl', 'c1');
    const gEvents = [
      JSON.stringify({ role: 'user', timestamp: '2026-12-15T10:00:00Z', content: 'Audit CSS' }),
      JSON.stringify({ role: 'model', timestamp: '2026-12-15T10:00:12Z', model: 'gemini-2.5-pro', toolCalls: [{ name: 'read_file' }] }),
      JSON.stringify({ role: 'model', timestamp: '2026-12-15T10:00:45Z', model: 'gemini-2.5-pro', done: true, content: 'Complete' }),
    ].flatMap((l) => gemini.parseLine(l, gCtx));
    assert.deepEqual(gEvents.map((e) => e.type), ['turn_started', 'phase_activity', 'turn_finished']);

    const cursor = new CursorAdapter();
    const cCtx = makeCtx('/home/dev/.cursor/projects/p1/agent-transcripts/t1.jsonl', 't1');
    const cEvents = [
      JSON.stringify({ role: 'user', timestamp: '2026-12-15T10:00:00Z', content: 'Add tests' }),
      JSON.stringify({ role: 'assistant', timestamp: '2026-12-15T10:00:25Z', model: 'claude-4-sonnet', tool_calls: [{ name: 'run_command' }] }),
      JSON.stringify({ role: 'assistant', timestamp: '2026-12-15T10:01:10Z', status: 'completed', content: 'Tests pass' }),
    ].flatMap((l) => cursor.parseLine(l, cCtx));
    assert.deepEqual(cEvents.map((e) => e.type), ['turn_started', 'phase_activity', 'turn_finished']);
  });
});

describe('IncrementalJsonlReader & runBackfill edge cases', () => {
  it('buffers partial half-written JSONL lines until newline arrives and handles CRLF', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-eta-jsonl-'));
    const filePath = path.join(tmpDir, 'live.jsonl');
    try {
      const reader = new IncrementalJsonlReader();
      fs.writeFileSync(filePath, '{"a":1}\r\n{"b":', 'utf8');
      assert.deepEqual(reader.readNewLines(filePath), ['{"a":1}']);

      fs.appendFileSync(filePath, '2}\r\n', 'utf8');
      assert.deepEqual(reader.readNewLines(filePath), ['{"b":2}']);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('handles missing tool directories cleanly and imports local fixture sessions via backfill', () => {
    const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-eta-home-'));
    const store = new SqliteEtaStore(':memory:');
    try {
      // Empty home -> 0 tools, 0 errors
      const emptyRes = runBackfill(store, { homeDir: fakeHome });
      assert.equal(emptyRes.scannedFiles, 0);
      assert.equal(emptyRes.importedRuns, 0);

      // Add a Codex session with a malformed line mixed in
      const codexDir = path.join(fakeHome, '.codex', 'sessions', '2026', '12', '15');
      fs.mkdirSync(codexDir, { recursive: true });
      fs.writeFileSync(
        path.join(codexDir, 'rollout-1.jsonl'),
        [
          'NOT VALID JSON {{{',
          JSON.stringify({ timestamp: '2026-12-15T10:00:00Z', type: 'session_meta', payload: { model: 'gpt-6', cwd: 'C:\\repo\\demo' } }),
          JSON.stringify({ timestamp: '2026-12-15T10:00:01Z', type: 'event_msg', payload: { type: 'task_started', message: 'Ship v1' } }),
          JSON.stringify({ timestamp: '2026-12-15T10:02:01Z', type: 'event_msg', payload: { type: 'task_complete' } }),
        ].join('\r\n') + '\r\n',
        'utf8'
      );

      const res = runBackfill(store, { homeDir: fakeHome });
      assert.deepEqual(res.detectedTools, ['codex']);
      assert.equal(res.scannedFiles, 1);
      assert.equal(res.importedRuns, 1);
      assert.equal(store.getRecentRuns(5)[0].activeDurationMs, 120_000);
    } finally {
      store.close();
      fs.rmSync(fakeHome, { recursive: true, force: true });
    }
  });
});
