import type { Server } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import type { DashboardSnapshot } from '../types.js';
import type { TrackerNotification } from '../engine/sessionTracker.js';

export type WsMessage =
  | { type: 'snapshot'; payload: DashboardSnapshot }
  | { type: 'notification'; payload: TrackerNotification };

export class WsHub {
  private readonly wss: WebSocketServer;

  constructor(server: Server, getInitialSnapshot: () => DashboardSnapshot) {
    this.wss = new WebSocketServer({ server, path: '/ws' });
    this.wss.on('connection', (socket: WebSocket) => {
      try {
        const msg: WsMessage = {
          type: 'snapshot',
          payload: getInitialSnapshot(),
        };
        socket.send(JSON.stringify(msg));
      } catch {
        // Ignore transient write errors
      }
    });
  }

  broadcastSnapshot(snapshot: DashboardSnapshot): void {
    this.broadcast({ type: 'snapshot', payload: snapshot });
  }

  broadcastNotification(notification: TrackerNotification): void {
    this.broadcast({ type: 'notification', payload: notification });
  }

  private broadcast(message: WsMessage): void {
    if (this.wss.clients.size === 0) return;
    const raw = JSON.stringify(message);
    for (const client of this.wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.send(raw);
        } catch {
          // Ignore closed client errors
        }
      }
    }
  }

  close(): Promise<void> {
    return new Promise((resolve) => {
      for (const client of this.wss.clients) {
        try {
          client.terminate();
        } catch {
          // Ignore
        }
      }
      this.wss.close(() => resolve());
    });
  }
}
