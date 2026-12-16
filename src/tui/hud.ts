import type { DashboardSnapshot } from '../types.js';
import { renderHudFrame } from './renderer.js';

export class TerminalHud {
  private readonly dashboardUrl: string;
  private readonly onToggleMute: () => void;
  private readonly onQuit: () => void;
  private started = false;
  private lastLineCount = 0;

  constructor(opts: {
    dashboardUrl: string;
    onToggleMute: () => void;
    onQuit: () => void;
  }) {
    this.dashboardUrl = opts.dashboardUrl;
    this.onToggleMute = opts.onToggleMute;
    this.onQuit = opts.onQuit;
  }

  start(): void {
    if (this.started || !process.stdout.isTTY) return;
    this.started = true;
    // Clear screen once, hide cursor
    process.stdout.write('\x1b[2J\x1b[H\x1b[?25l');

    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true);
      process.stdin.resume();
      process.stdin.setEncoding('utf8');
      process.stdin.on('data', this.handleKey);
    }
  }

  render(snapshot: DashboardSnapshot): void {
    const cols = process.stdout.columns || 104;
    const rows = process.stdout.rows || 28;
    const frame = renderHudFrame(snapshot, cols, this.dashboardUrl, rows);
    if (!process.stdout.isTTY) {
      return;
    }

    // Flicker-free cursor-home redraw with per-line clear-to-EOL
    const frameLines = frame.split('\n');
    const padded = frameLines.map((line) => `${line}\x1b[K`).join('\n');
    const clearTail =
      frameLines.length < this.lastLineCount ? '\x1b[J' : '';
    this.lastLineCount = frameLines.length;
    process.stdout.write(`\x1b[H${padded}\n${clearTail}`);
  }

  stop(): void {
    if (!this.started) return;
    this.started = false;
    if (process.stdin.isTTY) {
      process.stdin.off('data', this.handleKey);
      try {
        process.stdin.setRawMode(false);
      } catch {
        // Ignore raw mode restore errors
      }
      process.stdin.pause();
    }
    if (process.stdout.isTTY) {
      process.stdout.write('\x1b[?25h\n');
    }
  }

  private readonly handleKey = (key: string): void => {
    if (key === '\u0003' || key === 'q' || key === 'Q') {
      this.onQuit();
    } else if (key === 'm' || key === 'M') {
      this.onToggleMute();
    }
  };
}
