import mqtt, { type MqttClient } from 'mqtt';
import type { PeerMessage } from '../types';
import { validatePeerMessage } from './validation';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 chars (no ambiguous 0/O, 1/I)
const MAX_WIRE_BYTES = 65536;
const MAX_CLOCK_SKEW_MS = 120_000;
const PBKDF2_ITERS = 120_000;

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

export function generateSecretToken(): string {
  const bytes = new Uint8Array(16); // 128-bit cryptographic secret for QR sessions
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytesToBase64Url(bytes);
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function buildRemoteJoinUrl(code: string, brokerIndex = 0, secretToken = ''): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  const url = new URL(base);
  url.searchParams.set('role', 'remote');
  url.searchParams.set('code', normalizeRoomCode(code));
  url.searchParams.set('b', String(brokerIndex));
  if (secretToken) {
    url.searchParams.set('k', secretToken);
  }
  return url.toString();
}

export function getInitialRoleFromUrl(): {
  role: 'hub' | 'display' | 'remote';
  code: string;
  brokerIndex?: number;
  secretToken?: string;
} {
  if (typeof window === 'undefined') return { role: 'hub', code: '' };
  const params = new URLSearchParams(window.location.search);
  const roleParam = params.get('role');
  const codeParam = normalizeRoomCode(params.get('code') ?? '');
  const bRaw = params.get('b');
  const brokerIndex = bRaw !== null && /^\d+$/.test(bRaw) ? Number(bRaw) : undefined;
  const kRaw = params.get('k');
  const secretToken = kRaw && /^[A-Za-z0-9_-]{16,44}$/.test(kRaw) ? kRaw : undefined;
  if (roleParam === 'remote') return { role: 'remote', code: codeParam, brokerIndex, secretToken };
  if (roleParam === 'display') return { role: 'display', code: codeParam, brokerIndex, secretToken };
  return { role: 'hub', code: codeParam, brokerIndex, secretToken };
}

// ---- Web Crypto helpers ----

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

interface WireEnvelope {
  sid: string;
  seq: number;
  ts: number;
  msg: PeerMessage;
}

async function deriveRoomMaterial(
  code: string,
  secretToken?: string
): Promise<{ topicHash: string; key: CryptoKey | null; encrypted: boolean; strongKey: boolean }> {
  const clean = normalizeRoomCode(code);
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return { topicHash: `plain-${clean.toLowerCase()}`, key: null, encrypted: false, strongKey: false };
  }

  const encoder = new TextEncoder();
  const hasSecret = Boolean(secretToken && secretToken.length >= 16);
  const materialInput = hasSecret ? `${clean}:${secretToken}` : clean;

  if (hasSecret) {
    // High-entropy QR secret: fast SHA-256 is cryptographically strong (128+ bits)
    const topicDigest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(`optipair-v3-topic:${materialInput}`)));
    const topicHash = Array.from(topicDigest.slice(0, 16))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const keyRaw = await crypto.subtle.digest('SHA-256', encoder.encode(`optipair-v3-key:${materialInput}`));
    const key = await crypto.subtle.importKey('raw', keyRaw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
    return { topicHash, key, encrypted: true, strongKey: true };
  }

  // Manual 6-char room code: PBKDF2-HMAC-SHA256 slows offline brute force substantially
  const baseKey = await crypto.subtle.importKey('raw', encoder.encode(clean), { name: 'PBKDF2' }, false, ['deriveBits', 'deriveKey']);
  const topicBits = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode('optipair-v3-topic-salt'), iterations: PBKDF2_ITERS },
      baseKey,
      128
    )
  );
  const topicHash = Array.from(topicBits)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode('optipair-v3-key-salt'), iterations: PBKDF2_ITERS },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  return { topicHash, key, encrypted: true, strongKey: false };
}

async function encryptEnvelope(env: WireEnvelope, key: CryptoKey | null): Promise<string> {
  const json = JSON.stringify(env);
  if (!key) return `P:${json}`;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(json);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
  return `E:${bytesToBase64(iv)}.${bytesToBase64(cipher)}`;
}

async function decryptEnvelope(raw: string, key: CryptoKey | null): Promise<WireEnvelope | null> {
  if (raw.length > MAX_WIRE_BYTES) return null;
  try {
    let parsed: unknown = null;
    if (raw.startsWith('P:') && !key) {
      parsed = JSON.parse(raw.slice(2));
    } else if (raw.startsWith('E:') && key) {
      const body = raw.slice(2);
      const dot = body.indexOf('.');
      if (dot < 0) return null;
      const iv = base64ToBytes(body.slice(0, dot));
      const cipher = base64ToBytes(body.slice(dot + 1));
      if (iv.length !== 12 || cipher.length < 16) return null;
      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv as BufferSource },
        key,
        cipher as BufferSource
      );
      parsed = JSON.parse(new TextDecoder().decode(plainBuf));
    } else {
      return null;
    }

    if (!parsed || typeof parsed !== 'object') return null;
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.sid !== 'string' || obj.sid.length > 40) return null;
    if (typeof obj.seq !== 'number' || !Number.isInteger(obj.seq) || obj.seq < 1) return null;
    if (typeof obj.ts !== 'number' || !Number.isFinite(obj.ts)) return null;
    const validMsg = validatePeerMessage(obj.msg);
    if (!validMsg) return null;
    return { sid: obj.sid, seq: obj.seq, ts: obj.ts, msg: validMsg };
  } catch {
    return null;
  }
}

export interface PeerLinkCallbacks {
  onStatus: (status: ConnectionStatus, detail?: string) => void;
  onMessage: (msg: PeerMessage) => void;
  onLatency?: (rttMs: number) => void;
  onRemoteLabel?: (label: string) => void;
  onBrokerReady?: (brokerIndex: number, encrypted: boolean, strongKey: boolean) => void;
}

export class PeerLink {
  private client: MqttClient | null = null;
  private role: 'display' | 'remote';
  private callbacks: PeerLinkCallbacks;
  private destroyed = false;
  private connectedToPeer = false;
  private lastPeerSeenTs = 0;
  private key: CryptoKey | null = null;
  private mcKey: CryptoKey | null = null;
  private encrypted = true;
  private pubTopic = '';
  private subTopic = '';
  private mcPubTopic = '';
  private mcSubTopic = '';
  private usingManualChannel = false;
  private senderId = '';
  private txSeq = 0;
  private peerSeenSeq = new Map<string, number>();
  private sendQueue: Promise<void> = Promise.resolve();
  private heartbeatTimer: number | null = null;
  private helloTimer: number | null = null;
  private connectTimeoutTimer: number | null = null;
  private watchdogTimer: number | null = null;
  public roomCode = '';
  public secretToken = '';
  public brokerIndex = 0;

  constructor(role: 'display' | 'remote', callbacks: PeerLinkCallbacks) {
    this.role = role;
    this.callbacks = callbacks;
    this.senderId = `${role[0]}-${Math.random().toString(36).slice(2, 12)}`;
  }

  public startHost(preferredCode?: string, brokerIdx = 0): void {
    this.cleanup();
    this.destroyed = false;
    this.peerSeenSeq.clear();
    this.txSeq = 0;
    this.roomCode = normalizeRoomCode(preferredCode || generateRoomCode(6));
    this.secretToken = generateSecretToken();
    this.brokerIndex = brokerIdx % RELAY_BROKERS.length;
    this.callbacks.onStatus('initializing', 'Opening encrypted wireless room…');
    void this.openRelay(this.brokerIndex, true, this.secretToken);
  }

  public connectToHost(code: string, brokerIdx?: number, secretToken?: string): void {
    const clean = normalizeRoomCode(code);
    if (clean.length < 4) {
      this.callbacks.onStatus('error', 'Please enter a valid room code.');
      return;
    }
    this.cleanup();
    this.destroyed = false;
    this.peerSeenSeq.clear();
    this.txSeq = 0;
    this.roomCode = clean;
    this.secretToken = secretToken || '';
    this.brokerIndex = brokerIdx !== undefined ? brokerIdx % RELAY_BROKERS.length : 0;
    this.callbacks.onStatus('connecting', `Connecting to room ${clean}…`);
    void this.openRelay(this.brokerIndex, brokerIdx !== undefined, secretToken);
  }

  private async openRelay(bIdx: number, fixedBroker: boolean, secretToken?: string): Promise<void> {
    if (this.destroyed) return;
    this.stopTimers();
    const prev = this.client;
    this.client = null;
    try {
      prev?.end(true);
    } catch {
      // ignore
    }
    this.brokerIndex = bIdx;

    const { topicHash, key, encrypted, strongKey } = await deriveRoomMaterial(this.roomCode, secretToken);
    if (this.destroyed) return;
    this.key = key;
    this.encrypted = encrypted;
    this.usingManualChannel = false;
    // Separate topic suffixes for QR-token rooms (128-bit) vs manual code rooms (PBKDF2)
    const modeTag = strongKey ? 'qr' : 'mc';
    this.pubTopic = `optipair/v3/${modeTag}/${topicHash}/${this.role === 'display' ? 'd2r' : 'r2d'}`;
    this.subTopic = `optipair/v3/${modeTag}/${topicHash}/${this.role === 'display' ? 'r2d' : 'd2r'}`;

    // Display also listens on the PBKDF2 manual-code topic until a peer connects,
    // so both QR scanning (128-bit) and manual 6-char entry work seamlessly.
    let mcMat: { topicHash: string; key: CryptoKey | null } | null = null;
    if (this.role === 'display' && strongKey) {
      mcMat = await deriveRoomMaterial(this.roomCode, undefined);
      if (this.destroyed) return;
      this.mcKey = mcMat.key;
      this.mcPubTopic = `optipair/v3/mc/${mcMat.topicHash}/d2r`;
      this.mcSubTopic = `optipair/v3/mc/${mcMat.topicHash}/r2d`;
    } else {
      this.mcKey = null;
      this.mcPubTopic = '';
      this.mcSubTopic = '';
    }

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
      if (this.destroyed || opened || this.client !== client) return;
      if (bIdx + 1 < RELAY_BROKERS.length) {
        this.callbacks.onStatus(
          this.role === 'display' ? 'initializing' : 'connecting',
          `Trying backup relay (${bIdx + 2}/${RELAY_BROKERS.length})…`
        );
        void this.openRelay(bIdx + 1, fixedBroker, secretToken);
      } else {
        this.callbacks.onStatus('error', 'Could not reach any wireless relay broker. Check your internet connection.');
      }
    }, 6500);

    client.on('connect', () => {
      if (this.destroyed || this.client !== client) return;
      opened = true;
      if (this.connectTimeoutTimer !== null) {
        window.clearTimeout(this.connectTimeoutTimer);
        this.connectTimeoutTimer = null;
      }

      const topicsToSub = this.mcSubTopic ? [this.subTopic, this.mcSubTopic] : [this.subTopic];
      client.subscribe(topicsToSub, { qos: 0 }, (err) => {
        if (this.destroyed || this.client !== client) return;
        if (err) {
          this.callbacks.onStatus('error', `Relay subscribe error: ${err.message}`);
          return;
        }
        this.callbacks.onBrokerReady?.(bIdx, encrypted, strongKey);

        if (this.role === 'display') {
          const warn = encrypted ? '' : ' (Warning: unencrypted HTTP — use HTTPS!)';
          this.callbacks.onStatus('waiting', `Room ${this.roomCode} ready — scan QR or enter code on remote.${warn}`);
          this.startWatchdog();
        } else {
          if (!this.connectedToPeer) {
            this.sendHello();
            let attempts = 0;
            if (this.helloTimer !== null) window.clearInterval(this.helloTimer);
            this.helloTimer = window.setInterval(() => {
              if (this.destroyed || this.client !== client || this.connectedToPeer) {
                if (this.helloTimer !== null) {
                  window.clearInterval(this.helloTimer);
                  this.helloTimer = null;
                }
                return;
              }
              attempts++;
              if (attempts > 6 && !fixedBroker && bIdx + 1 < RELAY_BROKERS.length) {
                this.callbacks.onStatus('connecting', `Searching room ${this.roomCode} on backup relay…`);
                void this.openRelay(bIdx + 1, false, secretToken);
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
          }
          this.startWatchdog();
        }
      });
    });

    client.on('message', async (topic, payload) => {
      if (this.destroyed || this.client !== client) return;
      const isQrTopic = topic === this.subTopic;
      const isMcTopic = Boolean(this.mcSubTopic && topic === this.mcSubTopic);
      if (!isQrTopic && !isMcTopic) return;
      if (payload.length > MAX_WIRE_BYTES) return;

      const decryptKey = isMcTopic ? this.mcKey : this.key;
      const env = await decryptEnvelope(payload.toString(), decryptKey);
      if (this.destroyed || this.client !== client || !env) return;

      // Drop stale / replayed packets (allow 2-min clock skew between devices)
      if (Math.abs(Date.now() - env.ts) > MAX_CLOCK_SKEW_MS) return;
      const lastSeq = this.peerSeenSeq.get(env.sid) ?? 0;
      if (env.seq <= lastSeq) return;
      this.peerSeenSeq.set(env.sid, env.seq);
      if (this.peerSeenSeq.size > 12) {
        const firstKey = this.peerSeenSeq.keys().next().value;
        if (firstKey) this.peerSeenSeq.delete(firstKey);
      }

      this.lastPeerSeenTs = Date.now();
      const msg = env.msg;
      let repliedHello = false;

      if (!this.connectedToPeer) {
        this.connectedToPeer = true;
        // Lock active channel to whichever authenticated first and drop the unused topic
        if (this.role === 'display' && this.mcSubTopic) {
          if (isMcTopic) {
            this.usingManualChannel = true;
            client.unsubscribe(this.subTopic);
          } else {
            this.usingManualChannel = false;
            client.unsubscribe(this.mcSubTopic);
          }
        }
        if (this.helloTimer !== null) {
          window.clearInterval(this.helloTimer);
          this.helloTimer = null;
        }
        this.callbacks.onStatus(
          'connected',
          `Connected (${this.encrypted ? (this.usingManualChannel ? 'PBKDF2 E2EE' : '128-bit E2EE') : 'Unencrypted'})`
        );
        if (this.role === 'display') {
          this.sendHello();
          repliedHello = true;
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
        if (this.role === 'display' && !repliedHello) {
          this.sendHello();
        }
      }
      this.callbacks.onMessage(msg);
    });

    client.on('error', (err) => {
      if (this.destroyed || this.client !== client || !opened) return;
      this.callbacks.onStatus('error', `Relay error: ${err.message || 'connection issue'}`);
    });

    client.on('offline', () => {
      if (this.destroyed || this.client !== client || !opened) return;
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
    this.send({ type: 'HELLO', role: this.role, label, version: 3 });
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
    const client = this.client;
    const topic = this.usingManualChannel && this.mcPubTopic ? this.mcPubTopic : this.pubTopic;
    const activeKey = this.usingManualChannel && this.mcKey ? this.mcKey : this.key;
    if (!client || !client.connected || !topic) return false;

    const env: WireEnvelope = {
      sid: this.senderId,
      seq: ++this.txSeq,
      ts: Date.now(),
      msg,
    };

    // Strict FIFO async queue so Web Crypto encryptions never publish out-of-order
    this.sendQueue = this.sendQueue
      .then(async () => {
        if (this.destroyed || this.client !== client || !client.connected) return;
        const payload = await encryptEnvelope(env, activeKey);
        if (!this.destroyed && this.client === client && client.connected) {
          client.publish(topic, payload, { qos: 0 });
        }
      })
      .catch(() => undefined);
    return true;
  }

  public isConnected(): boolean {
    return this.connectedToPeer && Boolean(this.client?.connected);
  }

  public cleanup(): void {
    this.destroyed = true;
    this.connectedToPeer = false;
    this.stopTimers();
    const prev = this.client;
    this.client = null;
    try {
      prev?.end(true);
    } catch {
      // ignore
    }
  }
}
