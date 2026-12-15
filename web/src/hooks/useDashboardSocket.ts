import { useCallback, useEffect, useRef, useState } from 'react';
import type { DashboardSnapshot } from '../types';

function playGentleWebChime(kind: 'completed' | 'waiting') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const now = ctx.currentTime;
    if (kind === 'completed') {
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.14); // E5
    } else {
      osc.frequency.setValueAtTime(440, now); // A4
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  } catch {
    // Ignore audio context autoplay blocks
  }
}

export function useDashboardSocket() {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const mutedRef = useRef(false);

  useEffect(() => {
    if (snapshot) mutedRef.current = snapshot.muted;
  }, [snapshot]);

  useEffect(() => {
    let closed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    // Initial REST fetch for instant first paint
    fetch('/api/state')
      .then((r) => r.json())
      .then((data: DashboardSnapshot) => {
        if (!closed) setSnapshot(data);
      })
      .catch(() => {});

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      ws.onopen = () => {
        if (!closed) setConnected(true);
      };
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as
            | { type: 'snapshot'; payload: DashboardSnapshot }
            | { type: 'notification'; payload: { type: 'completed' | 'waiting' } };
          if (msg.type === 'snapshot') {
            setSnapshot(msg.payload);
          } else if (msg.type === 'notification' && !mutedRef.current) {
            playGentleWebChime(msg.payload.type);
          }
        } catch {
          // Ignore malformed frame
        }
      };
      ws.onclose = () => {
        if (closed) return;
        setConnected(false);
        reconnectTimer = window.setTimeout(connect, 1500);
      };
      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  const toggleMute = useCallback(async () => {
    try {
      const res = await fetch('/api/settings/mute', { method: 'POST' });
      const data = (await res.json()) as { muted: boolean };
      setSnapshot((prev) => (prev ? { ...prev, muted: data.muted } : prev));
    } catch {
      // Ignore transient errors
    }
  }, []);

  return { snapshot, connected, toggleMute };
}
