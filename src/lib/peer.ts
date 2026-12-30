import mqtt, { type MqttClient } from 'mqtt';
import type { PeerMessage } from '../types';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // omits ambiguous 0/O, 1/I

export const RELAY_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
] as const;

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

export function buildRemoteJoinUrl(code: string, brokerIndex = 0): string {
  const url = new URL(window.location.href);
  url.searchParams.set('role', 'remote');
  url.searchParams.set('code', normalizeRoomCode(code));
  url.searchParams.set('b', String(brokerIndex));
  url.hash = '';
  return url.toString();
}

export function getInitialRoleFromUrl(): { role: 'hub' | 'display' | 'remote'; code: string; brokerIndex?: number } {
  if (typeof window === 'undefined') return { role: 'hub', code: '' };
  const params = new URLSearchParams(window.location.search);
  const roleParam = params.get('role');
  const codeParam = normalizeRoomCode(params.get('code') ?? '');
  const bRaw = params.get('b');
  const brokerIndex = bRaw !== null && /^\d+$/.test(bRaw) ? Number(bRaw) : undefined;
  if (roleParam === 'remote') return { role: 'remote', code: codeParam, brokerIndex };
  if (roleParam === 'display') return { role: 'display', code: codeParam, brokerIndex };
  return { role: 'hub', code: codeParam, brokerIndex };
}

// ---- Web Crypto SHA-256 + AES-256-GCM helpers ----

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function sha256Bytes(text: string): Promise<ArrayBuffer> {
  const enc = new TextEncoder().encode(text);
  return crypto.subtle.digest('SHA-256', enc);
}

async function deriveRoomMaterial(code: string): Promise<{ topicHash: string; key: CryptoKey | null }> {
  const clean = normalizeRoomCode(code);
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return { topicHash: `plain-${clean.toLowerCase()}`, key: null };
  }
  const topicDigest = new Uint8Array(await sha256Bytes(`optipair-v2-topic:${clean}`));
  const topicHash = Array.from(topicDigest.slice(0, 12))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const keyRaw = await sha256Bytes(`optipair-v2-key:${clean}`);
  const key = await crypto.subtle.importKey('raw', keyRaw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  return { topicHash, key };
}

async function encryptMessage(msg: PeerMessage, key: CryptoKey | null): Promise<string> {
  const json = JSON.stringify(msg);
  if (!key) return `P:${json}`;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(json);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
  return `E:${bytesToBase64(iv)}.${bytesToBase64(cipher)}`;
}

async function decryptMessage(raw: string, key: CryptoKey | null): Promise<PeerMessage | null> {
  try {
    if (raw.startsWith('P:')) {
      return JSON.parse(raw.slice(2)) as PeerMessage;
    }
    if (raw.startsWith('E:') && key) {
      const body = raw.slice(2);
      const dot = body.indexOf('.');
      if (dot < 0) return null;
      const iv = base64ToBytes(body.slice(0, dot));
      const cipher = base64ToBytes(body.slice(dot + 1));
      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv as BufferSource },
        key,
        cipher as BufferSource
      );
      return JSON.parse(new TextDecoder().decode(plainBuf)) as PeerMessage;
    }
  } catch {
    return null;
  }
  return null;
}

export interface PeerLinkCallbacks {
  onStatus: (status: ConnectionStatus, detail?: string) => void;
  onMessage: (msg: PeerMessage) => void;
  onLatency?: (rttMs: number) => void;
  onRemoteLabel?: (label: string) => void;
  onBrokerReady?: (brokerIndex: number) => void;
}

export class PeerLink {
  private client: MqttClient | null = null;
  private role: 'display' | 'remote';
  private callbacks: PeerLinkCallbacks;
  private destroyed = false;
  private connectedToPeer = false;
  private lastPeerSeenTs = 0;
  private key: CryptoKey | null = null;
  private pubTopic = '';
  private subTopic = '';
  private heartbeatTimer: number | null = null;
  private helloTimer: number | null = null;
  private connectTimeoutTimer: number | null = null;
  private watchdogTimer: number | null = null;
  public roomCode = '';
  public brokerIndex = 0;

  constructor(role: 'display' | 'remote', callbacks: PeerLinkCallbacks) {
    this.role = role;
    this.callbacks = callbacks;
  }

  public startHost(preferredCode?: string, brokerIdx = 0): void {
    this.cleanup();
    this.destroyed = false;
    this.roomCode = normalizeRoomCode(preferredCode || generateRoomCode(6));
    this.brokerIndex = brokerIdx % RELAY_BROKERS.length;
    this.callbacks.onStatus('initializing', 'Opening encrypted wireless room…');
    void this.openRelay(this.brokerIndex, true);
  }

  public connectToHost(code: string, brokerIdx?: number): void {
    const clean = normalizeRoomCode(code);
    if (clean.length < 4) {
      this.callbacks.onStatus('error', 'Please enter a valid room code.');
      return;
    }
    this.cleanup();
    this.destroyed = false;
    this.roomCode = clean;
    this.brokerIndex = brokerIdx !== undefined ? brokerIdx % RELAY_BROKERS.length : 0;
    this.callbacks.onStatus('connecting', `Connecting to room ${clean}…`);
    void this.openRelay(this.brokerIndex, brokerIdx !== undefined);
  }

  private async openRelay(bIdx: number, fixedBroker: boolean): Promise<void> {
    if (this.destroyed) return;
    this.stopTimers();
    try {
      this.client?.end(true);
    } catch {
      // ignore
    }
    this.client = null;
    this.brokerIndex = bIdx;

    const { topicHash, key } = await deriveRoomMaterial(this.roomCode);
    if (this.destroyed) return;
    this.key = key;
    this.pubTopic = `optipair/v2/${topicHash}/${this.role === 'display' ? 'd2r' : 'r2d'}`;
    this.subTopic = `optipair/v2/${topicHash}/${this.role === 'display' ? 'r2d' : 'd2r'}`;

    const brokerUrl = RELAY_BROKERS[bIdx];
    const clientId = `op-${this.role[0]}-${Math.random().toString(36).slice(2, 10)}`;

    let opened = false;
    const client = mqtt.connect(brokerUrl, {
      clientId,
      clean: true,
      keepalive: 30,
      reconnectPeriod: 2500,
      connectTimeout: 8000,
      protocolVersion: 4,
    });
    this.client = client;

    // Fallback to next broker if initial WebSocket connect stalls
    this.connectTimeoutTimer = window.setTimeout(() => {
      if (this.destroyed || opened) return;
      if (bIdx + 1 < RELAY_BROKERS.length) {
        this.callbacks.onStatus(
          this.role === 'display' ? 'initializing' : 'connecting',
          `Trying backup relay (${bIdx + 2}/${RELAY_BROKERS.length})…`
        );
        void this.openRelay(bIdx + 1, fixedBroker);
      } else {
        this.callbacks.onStatus('error', 'Could not reach any wireless relay broker. Check your internet connection.');
      }
    }, 6500);

    client.on('connect', () => {
      if (this.destroyed) return;
      opened = true;
      if (this.connectTimeoutTimer !== null) {
        window.clearTimeout(this.connectTimeoutTimer);
        this.connectTimeoutTimer = null;
      }

      client.subscribe(this.subTopic, { qos: 0 }, (err) => {
        if (this.destroyed) return;
        if (err) {
          this.callbacks.onStatus('error', `Relay subscribe error: ${err.message}`);
          return;
        }
        this.callbacks.onBrokerReady?.(bIdx);

        if (this.role === 'display') {
          this.callbacks.onStatus('waiting', `Room ${this.roomCode} ready — scan QR or enter code on remote.`);
          this.startWatchdog();
        } else {
          // Remote repeatedly greets Display until Display answers
          this.sendHello();
          let attempts = 0;
          this.helloTimer = window.setInterval(() => {
            if (this.destroyed || this.connectedToPeer) {
              if (this.helloTimer !== null) {
                window.clearInterval(this.helloTimer);
                this.helloTimer = null;
              }
              return;
            }
            attempts++;
            if (attempts > 6 && !fixedBroker && bIdx + 1 < RELAY_BROKERS.length) {
              // Automatically try next broker in case Display picked backup relay
              this.callbacks.onStatus('connecting', `Searching room ${this.roomCode} on backup relay…`);
              void this.openRelay(bIdx + 1, false);
              return;
            }
            if (attempts > 16) {
              this.callbacks.onStatus(
                'error',
                `Room "${this.roomCode}" did not respond. Make sure the Display lobby is open.`
              );
              if (this.helloTimer !== null) {
                window.clearInterval(this.helloTimer);
                this.helloTimer = null;
              }
              return;
            }
            this.sendHello();
          }, 900);
          this.startWatchdog();
        }
      });
    });

    client.on('message', async (topic, payload) => {
      if (this.destroyed || topic !== this.subTopic) return;
      const msg = await decryptMessage(payload.toString(), this.key);
      if (!msg || typeof msg !== 'object' || !('type' in msg)) return;

      this.lastPeerSeenTs = Date.now();

      if (!this.connectedToPeer) {
        this.connectedToPeer = true;
        if (this.helloTimer !== null) {
          window.clearInterval(this.helloTimer);
          this.helloTimer = null;
        }
        this.callbacks.onStatus('connected', `Connected to ${this.role === 'display' ? 'Remote' : 'Display'}`);
        if (this.role === 'display') {
          this.sendHello();
        }
        this.startHeartbeat();
      }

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
        if (this.role === 'display') {
          this.sendHello();
        }
      }
      this.callbacks.onMessage(msg);
    });

    client.on('error', (err) => {
      if (this.destroyed) return;
      if (!opened) return; // connect timeout handles failover
      this.callbacks.onStatus('error', `Relay error: ${err.message || 'connection issue'}`);
    });

    client.on('offline', () => {
      if (this.destroyed || !opened) return;
      this.callbacks.onStatus('disconnected', 'Offline — reconnecting…');
    });
  }

  private sendHello(): void {
    const label =
      typeof navigator !== 'undefined'
        ? /iPhone|iPad|Android/i.test(navigator.userAgent)
          ? 'Mobile Device'
          : 'Desktop / Laptop'
        : 'Device';
    this.send({ type: 'HELLO', role: this.role, label, version: 2 });
  }

  private startHeartbeat(): void {
    if (this.heartbeatTimer !== null) window.clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = window.setInterval(() => {
      if (this.connectedToPeer && this.client?.connected) {
        this.send({ type: 'PING', ts: Date.now() });
      }
    }, 3500);
  }

  private startWatchdog(): void {
    if (this.watchdogTimer !== null) window.clearInterval(this.watchdogTimer);
    this.watchdogTimer = window.setInterval(() => {
      if (!this.connectedToPeer) return;
      if (Date.now() - this.lastPeerSeenTs > 13000) {
        this.connectedToPeer = false;
        if (this.heartbeatTimer !== null) {
          window.clearInterval(this.heartbeatTimer);
          this.heartbeatTimer = null;
        }
        if (this.role === 'display') {
          this.callbacks.onStatus('waiting', 'Remote disconnected — waiting to reconnect…');
        } else {
          this.callbacks.onStatus('disconnected', 'Display lost connection.');
        }
      }
    }, 3000);
  }

  private stopTimers(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.helloTimer !== null) {
      window.clearInterval(this.helloTimer);
      this.helloTimer = null;
    }
    if (this.connectTimeoutTimer !== null) {
      window.clearTimeout(this.connectTimeoutTimer);
      this.connectTimeoutTimer = null;
    }
    if (this.watchdogTimer !== null) {
      window.clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  public send(msg: PeerMessage): boolean {
    if (!this.client || !this.client.connected || !this.pubTopic) return false;
    void encryptMessage(msg, this.key).then((payload) => {
      if (!this.destroyed && this.client?.connected) {
        this.client.publish(this.pubTopic, payload, { qos: 0 });
      }
    });
    return true;
  }

  public isConnected(): boolean {
    return this.connectedToPeer && Boolean(this.client?.connected);
  }

  public cleanup(): void {
    this.destroyed = true;
    this.connectedToPeer = false;
    this.stopTimers();
    try {
      this.client?.end(true);
    } catch {
      // ignore
    }
    this.client = null;
  }
}
