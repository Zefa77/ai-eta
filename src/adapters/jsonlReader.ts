import fs from 'node:fs';

interface FileCursor {
  offset: number;
  remainder: string;
}

/**
 * Strictly read-only incremental JSONL reader.
 * Opens files with 'r', reads only appended bytes, buffers incomplete trailing
 * lines until a newline arrives, and handles CRLF and file truncation safely.
 */
export class IncrementalJsonlReader {
  private readonly cursors = new Map<string, FileCursor>();

  readNewLines(filePath: string): string[] {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(filePath);
    } catch {
      return [];
    }
    if (!stat.isFile()) return [];

    let cursor = this.cursors.get(filePath);
    if (!cursor) {
      cursor = { offset: 0, remainder: '' };
      this.cursors.set(filePath, cursor);
    }

    // Handle file truncation/rotation
    if (stat.size < cursor.offset) {
      cursor.offset = 0;
      cursor.remainder = '';
    }

    const bytesToRead = stat.size - cursor.offset;
    if (bytesToRead <= 0) return [];

    let fd: number | null = null;
    try {
      fd = fs.openSync(filePath, 'r');
      const buf = Buffer.allocUnsafe(bytesToRead);
      const bytesRead = fs.readSync(fd, buf, 0, bytesToRead, cursor.offset);
      cursor.offset += bytesRead;
      const chunk = cursor.remainder + buf.subarray(0, bytesRead).toString('utf8');
      const parts = chunk.split(/\r?\n/);
      // Keep the last segment buffered if the file did not end with a newline
      cursor.remainder = parts.pop() ?? '';
      return parts.filter((line) => line.trim().length > 0);
    } catch {
      return [];
    } finally {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {
          // Ignore close errors
        }
      }
    }
  }

  /**
   * Reads an entire file from byte 0 (used by backfill). Does not lock or modify.
   */
  static readAllCompleteLines(filePath: string): string[] {
    try {
      const content = fs.readFileSync(filePath, 'utf8');
      return content
        .split(/\r?\n/)
        .filter((line) => line.trim().length > 0);
    } catch {
      return [];
    }
  }

  seekToEnd(filePath: string): void {
    try {
      const stat = fs.statSync(filePath);
      if (stat.isFile()) {
        this.cursors.set(filePath, { offset: stat.size, remainder: '' });
      }
    } catch {
      // Ignore missing files
    }
  }

  forget(filePath: string): void {
    this.cursors.delete(filePath);
  }
}
