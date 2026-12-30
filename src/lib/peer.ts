import Peer, { type DataConnection } from 'peerjs';
import type { PeerMessage } from '../types';

const PEER_PREFIX = 'optipair-room-';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // omits ambiguous 0/O, 1/I

export type ConnectionStatus = 'idle' | 'initializing' | 'waiting' | 'connecting' | 'connected' | 'disconnected' | 'error';

export function generateRoomCode(length = 6): string {
  let code = '';
  const arr = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
    for (let i = 0; i < length; i++) {
      code += CODE_ALPHABET[arr[i] % CODE_ALPHABET.length];
    }
  } else {
    for (let i = 0; i < length; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function peerIdForCode(code: string): string {
  return `${PEER_PREFIX}${normalizeRoomCode(code)}`;
}

export function buildRemoteJoinUrl(code: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('role', 'remote');
  url.searchParams.set('code', normalizeRoomCode(code));
  url.hash = '';
  return url.toString();
}

export function getInitialRoleFromUrl(): { role: 'hub' | 'display' | 'remote'; code: string } {
  if (typeof window === 'undefined') return { role: 'hub', code: '' };
  const params = new URLSearchParams(window.location.search);
  const roleParam = params.get('role');
  const codeParam = normalizeRoomCode(params.get('code') ?? '');
  if (roleParam === 'remote') return { role: 'remote', code: codeParam };
  if (roleParam === 'display') return { role: 'display', code: codeParam };
  return { role: 'hub', code: codeParam };
}

export interface PeerLinkCallbacks {
  onStatus: (status: ConnectionStatus, detail?: string) => void;
  onMessage: (msg: PeerMessage) => void;
  onLatency?: (rttMs: number) => void;
  onRemoteLabel?: (label: string) => void;
}

export class PeerLink {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private heartbeatTimer: number | null = null;
  private destroyed = false;
  private role: 'display' | 'remote';
  private callbacks: PeerLinkCallbacks;
  public roomCode = '';

  constructor(role: 'display' | 'remote', callbacks: PeerLinkCallbacks) {
    this.role = role;
    this.callbacks = callbacks;
  }

  public startHost(preferredCode?: string, retries = 3): void {
    this.cleanup();
    this.destroyed = false;
    this.roomCode = normalizeRoomCode(preferredCode || generateRoomCode(6));
    this.callbacks.onStatus('initializing', 'Opening wireless room…');

    const peer = new Peer(peerIdForCode(this.roomCode), {
      debug: 0,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' },
          {
            urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'],
            username: 'peerjs',
            credential: 'peerjsp',
          },
        ],
        sdpSemantics: 'unified-plan',
      },
    });
    this.peer = peer;

    peer.on('open', () => {
      if (this.destroyed) return;
      this.callbacks.onStatus('waiting', `Room ${this.roomCode} ready — scan QR or enter code on remote.`);
    });

    peer.on('connection', (incoming) => {
      if (this.destroyed) return;
      if (this.conn && this.conn.open) {
        this.conn.close();
      }
      this.attachConnection(incoming);
    });

    peer.on('disconnected', () => {
      if (this.destroyed) return;
      this.callbacks.onStatus('disconnected', 'Signaling paused — attempting reconnect…');
      try {
        peer.reconnect();
      } catch {
        // Ignore
      }
    });

    peer.on('error', (err) => {
      if (this.destroyed) return;
      if (err.type === 'unavailable-id' && retries > 0) {
        this.startHost(generateRoomCode(6), retries - 1);
        return;
      }
      this.callbacks.onStatus('error', err.message || 'Wireless connection error.');
    });
  }

  public connectToHost(code: string): void {
    const clean = normalizeRoomCode(code);
    if (clean.length < 4) {
      this.callbacks.onStatus('error', 'Please enter a valid room code.');
      return;
    }
    this.cleanup();
    this.destroyed = false;
    this.roomCode = clean;
    this.callbacks.onStatus('connecting', `Connecting to room ${clean}…`);

    const peer = new Peer({
      debug: 0,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' },
          {
            urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'],
            username: 'peerjs',
            credential: 'peerjsp',
          },
        ],
        sdpSemantics: 'unified-plan',
      },
    });
    this.peer = peer;

    peer.on('open', () => {
      if (this.destroyed) return;
      const conn = peer.connect(peerIdForCode(clean), { reliable: true });
      this.attachConnection(conn);
    });

    peer.on('error', (err) => {
      if (this.destroyed) return;
      const message =
        err.type === 'peer-unavailable'
          ? `Room "${clean}" not found. Check the code on the Display screen.`
          : err.message || 'Could not reach room.';
      this.callbacks.onStatus('error', message);
    });
  }

  private attachConnection(conn: DataConnection): void {
    this.conn = conn;

    conn.on('open', () => {
      if (this.destroyed) return;
      this.callbacks.onStatus('connected', `Connected to ${this.role === 'display' ? 'Remote' : 'Display'}`);
      const label =
        typeof navigator !== 'undefined'
          ? /iPhone|iPad|Android/i.test(navigator.userAgent)
            ? 'Mobile Device'
            : 'Desktop / Laptop'
          : 'Device';
      this.send({ type: 'HELLO', role: this.role, label, version: 1 });
      this.startHeartbeat();
    });

    conn.on('data', (raw) => {
      if (this.destroyed) return;
      const msg = raw as PeerMessage;
      if (!msg || typeof msg !== 'object' || !('type' in msg)) return;

      if (msg.type === 'PING') {
        this.send({ type: 'PONG', ts: msg.ts });
        return;
      }
      if (msg.type === 'PONG') {
        const rtt = Math.max(1, Math.round(Date.now() - msg.ts));
        this.callbacks.onLatency?.(rtt);
        return;
      }
      if (msg.type === 'HELLO') {
        this.callbacks.onRemoteLabel?.(msg.label);
      }
      this.callbacks.onMessage(msg);
    });

    conn.on('close', () => {
      if (this.destroyed) return;
      this.stopHeartbeat();
      if (this.role === 'display') {
        this.callbacks.onStatus('waiting', 'Remote disconnected — waiting to reconnect…');
      } else {
        this.callbacks.onStatus('disconnected', 'Display disconnected.');
      }
    });

    conn.on('iceStateChanged', (state) => {
      if (this.destroyed) return;
      if (state === 'checking') {
        this.callbacks.onStatus('connecting', 'Negotiating wireless peer link…');
      } else if (state === 'failed') {
        this.callbacks.onStatus(
          'error',
          'Could not establish WebRTC link (check firewall/VPN or try same Wi-Fi).'
        );
      }
    });

    conn.on('error', (err) => {
      if (this.destroyed) return;
      const detail = err?.message || err?.type || 'unknown error';
      this.callbacks.onStatus('error', `Connection error: ${detail}`);
    });
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      if (this.conn && this.conn.open) {
        this.send({ type: 'PING', ts: Date.now() });
      }
    }, 3500);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  public send(msg: PeerMessage): boolean {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(msg);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  public isConnected(): boolean {
    return Boolean(this.conn && this.conn.open);
  }

  public cleanup(): void {
    this.destroyed = true;
    this.stopHeartbeat();
    try {
      this.conn?.close();
    } catch {
      // Ignore
    }
    this.conn = null;
    try {
      this.peer?.destroy();
    } catch {
      // Ignore
    }
    this.peer = null;
  }
}
