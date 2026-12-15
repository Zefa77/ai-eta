import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_PHASES,
  ALL_TOOLS,
  classifyTaskSize,
  emptyPhaseDurations,
} from '../src/types.js';

describe('shared domain types', () => {
  it('defines all 5 supported AI tools and 4 execution phases', () => {
    assert.deepEqual(ALL_TOOLS, [
      'antigravity',
      'codex',
      'claude-code',
      'gemini-cli',
      'cursor',
    ]);
    assert.deepEqual(ALL_PHASES, ['thinking', 'reading', 'coding', 'commands']);
  });

  it('classifies task sizes using spec thresholds (<2m, 2-10m, 10m+)', () => {
    assert.equal(classifyTaskSize(30_000), 'quick');
    assert.equal(classifyTaskSize(119_999), 'quick');
    assert.equal(classifyTaskSize(120_000), 'medium');
    assert.equal(classifyTaskSize(600_000), 'medium');
    assert.equal(classifyTaskSize(600_001), 'long');
  });

  it('creates zeroed phase duration objects', () => {
    assert.deepEqual(emptyPhaseDurations(), {
      thinking: 0,
      reading: 0,
      coding: 0,
      commands: 0,
    });
  });
});
