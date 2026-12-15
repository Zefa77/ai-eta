import fs from 'node:fs';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import type { SessionTracker, TrackerNotification } from '../engine/sessionTracker.js';
import type { EtaStore } from '../store/types.js';
import {
  ALL_TOOLS,
  type DashboardSnapshot,
  type TaskSize,
  type ToolId,
} from '../types.js';
import { WsHub } from './wsHub.js';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
};

export interface StartedServer {
  url: string;
  port: number;
  broadcastSnapshot: (snapshot: DashboardSnapshot) => void;
  broadcastNotification: (notification: TrackerNotification) => void;
  close: () => Promise<void>;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

function parseTool(raw: string | null): ToolId | undefined {
  if (!raw) return undefined;
  return (ALL_TOOLS as readonly string[]).includes(raw)
    ? (raw as ToolId)
    : undefined;
}

function parseTaskSize(raw: string | null): TaskSize | undefined {
  if (raw === 'quick' || raw === 'medium' || raw === 'long') return raw;
  return undefined;
}

export async function startServer(opts: {
  port: number;
  tracker: SessionTracker;
  store: EtaStore;
  webDistDir: string;
  onToggleMute: () => boolean;
}): Promise<StartedServer> {
  const { port, tracker, store, webDistDir, onToggleMute } = opts;

  let hub: WsHub | null = null;

  const server = http.createServer((req: IncomingMessage, res: ServerResponse) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
    const pathname = reqUrl.pathname;

    if (pathname === '/api/state' && req.method === 'GET') {
      sendJson(res, 200, tracker.tick());
      return;
    }

    if (pathname === '/api/estimate' && req.method === 'GET') {
      const tool = parseTool(reqUrl.searchParams.get('tool'));
      const model = reqUrl.searchParams.get('model') || undefined;
      const repoName = reqUrl.searchParams.get('repo') || undefined;
      const taskSize = parseTaskSize(reqUrl.searchParams.get('size'));
      const baseline = store.getBaseline({ tool, model, repoName, taskSize });
      const confidence =
        baseline.sampleCount >= 10
          ? 'high'
          : baseline.sampleCount >= 3
            ? 'medium'
            : 'low';
      sendJson(res, 200, { ...baseline, confidence });
      return;
    }

    if (pathname === '/api/options' && req.method === 'GET') {
      const runs = store.getAllRuns();
      const models = Array.from(new Set(runs.map((r) => r.model))).sort();
      const repos = Array.from(new Set(runs.map((r) => r.repoName))).sort();
      sendJson(res, 200, { tools: ALL_TOOLS, models, repos });
      return;
    }

    if (pathname === '/api/leaderboard' && req.method === 'GET') {
      const taskSize = parseTaskSize(reqUrl.searchParams.get('size'));
      sendJson(res, 200, store.getLeaderboard(taskSize));
      return;
    }

    if (pathname === '/api/xp' && req.method === 'GET') {
      sendJson(res, 200, store.getXpSummary());
      return;
    }

    if (pathname === '/api/settings/mute' && req.method === 'POST') {
      const muted = onToggleMute();
      const snapshot = tracker.tick();
      hub?.broadcastSnapshot(snapshot);
      sendJson(res, 200, { muted });
      return;
    }

    // Serve static web dashboard from dist/web/
    const safePath = path.normalize(pathname === '/' ? '/index.html' : pathname).replace(/^(\.\.[/\\])+/, '');
    let filePath = path.join(webDistDir, safePath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(webDistDir, 'index.html');
    }

    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Dashboard assets not built. Run npm run build.');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] ?? 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });
    fs.createReadStream(filePath).pipe(res);
  });

  let actualPort = port;
  const maxAttempts = port === 0 ? 1 : 20;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const candidate = port === 0 ? 0 : port + attempt;
    try {
      await new Promise<void>((resolve, reject) => {
        const onError = (err: NodeJS.ErrnoException) => {
          server.off('listening', onListening);
          reject(err);
        };
        const onListening = () => {
          server.off('error', onError);
          resolve();
        };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(candidate, '127.0.0.1');
      });
      const addr = server.address();
      actualPort = typeof addr === 'object' && addr ? addr.port : candidate;
      break;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | undefined)?.code;
      if (code === 'EADDRINUSE' && attempt < maxAttempts - 1) {
        continue;
      }
      throw err;
    }
  }

  hub = new WsHub(server, () => tracker.tick());
  const url = `http://localhost:${actualPort}`;

  return {
    url,
    port: actualPort,
    broadcastSnapshot: (snapshot) => hub?.broadcastSnapshot(snapshot),
    broadcastNotification: (notification) => hub?.broadcastNotification(notification),
    close: async () => {
      await hub?.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
