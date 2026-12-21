import express from 'express';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type ConnectionRole = 'host' | 'client';

interface RoomPermissions {
  allowControl: boolean;
  allowFileTransfer: boolean;
  allowClipboard: boolean;
}

interface PeerClient {
  ws: WebSocket;
  id: string;
  roomId: string;
  role: ConnectionRole;
  name: string;
  os: string;
  browser: string;
  deviceType: 'desktop' | 'mobile';
  joinedAt: number;
  failedPinAttempts: number;
  pinLockedUntil: number;
}

interface Room {
  id: string;
  hostId?: string;
  pinSalt?: string;
  pinHash?: string;
  hasPin: boolean;
  permissions: RoomPermissions;
  clients: Map<string, PeerClient>;
  createdAt: number;
}

interface RegisteredDeviceRecord {
  deviceId: string;
  name: string;
  os: string;
  browser: string;
  deviceType: 'desktop' | 'mobile';
  roomId: string;
  hasPin: boolean;
  online: boolean;
  lastSeen: number;
  registeredAt: number;
  ownerTokenHash: string;
  socket?: WebSocket;
}

const rooms = new Map<string, Room>();
const registeredDevices = new Map<string, RegisteredDeviceRecord>();
const pinRateLimits = new Map<string, { attempts: number; lockedUntil: number }>();

const ROOM_ID_REGEX = /^[A-Za-z0-9_-]{3,32}$/;
const MAX_WS_PAYLOAD_BYTES = 256 * 1024; // 256 KB strict frame cap
const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB max browser transfer
const MAX_FILE_CHUNKS = Math.ceil(MAX_FILE_SIZE_BYTES / (24 * 1024)) + 2;
const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCK_MS = 30_000;
const MAX_REGISTERED_DEVICES = 500;
const OFFLINE_DEVICE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const ALLOWED_RELAY_TYPES = new Set([
  'webrtc_offer',
  'webrtc_answer',
  'webrtc_ice_candidate',
  'remote_input',
  'remote_clipboard',
  'remote_window_focus',
  'file_transfer_meta',
  'file_transfer_chunk',
  'file_transfer_cancel',
  'session_command',
]);

const ALLOWED_REMOTE_INPUT_TYPES = new Set([
  'mousemove',
  'mousedown',
  'mouseup',
  'dblclick',
  'keydown',
  'keyup',
  'wheel',
  'text',
]);

function sanitizeText(input: unknown, maxLen: number, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const cleaned = input.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

function hashPin(pin: string, salt: string): Buffer {
  return crypto.scryptSync(pin, salt, 32);
}

function verifyPin(pin: string, salt: string, storedHashHex: string): boolean {
  try {
    const candidate = hashPin(pin, salt);
    const expected = Buffer.from(storedHashHex, 'hex');
    if (candidate.length !== expected.length) return false;
    return crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function verifyToken(token: string, expectedHashHex: string): boolean {
  if (!token || typeof token !== 'string') return false;
  try {
    const candidate = Buffer.from(hashToken(token), 'hex');
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (candidate.length !== expected.length) return false;
    return crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

function toPublicDevice(record: RegisteredDeviceRecord) {
  return {
    deviceId: record.deviceId,
    name: record.name,
    os: record.os,
    browser: record.browser,
    deviceType: record.deviceType,
    roomId: record.roomId,
    hasPin: record.hasPin,
    online: record.online,
    lastSeen: record.lastSeen,
    registeredAt: record.registeredAt,
  };
}

function pruneRegisteredDevices() {
  const cutoff = Date.now() - OFFLINE_DEVICE_TTL_MS;
  for (const [deviceId, record] of registeredDevices.entries()) {
    if (!record.online && record.lastSeen < cutoff) {
      registeredDevices.delete(deviceId);
    }
  }
}

function getPublicRegisteredDevices() {
  pruneRegisteredDevices();
  return Array.from(registeredDevices.values())
    .sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      return b.lastSeen - a.lastSeen;
    })
    .map(toPublicDevice);
}

function isPlainObject(val: unknown): val is Record<string, any> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_WS_PAYLOAD_BYTES,
  });

  server.on('upgrade', (req, socket, head) => {
    const rawUrl = req.url || '';
    const qIndex = rawUrl.indexOf('?');
    const pathname = qIndex !== -1 ? rawUrl.slice(0, qIndex) : rawUrl;
    if (pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  // Health & room summary endpoint (never leaks PINs or secrets)
  app.get('/api/health', (_req, res) => {
    let totalPeers = 0;
    rooms.forEach((r) => {
      totalPeers += r.clients.size;
    });
    pruneRegisteredDevices();
    res.json({
      status: 'ok',
      activeRooms: rooms.size,
      activePeers: totalPeers,
      registeredDevices: registeredDevices.size,
      uptime: Math.floor(process.uptime()),
      timestamp: Date.now(),
    });
  });

  // Public registered PC directory (never exposes ownerTokenHash or PIN hashes)
  app.get('/api/devices', (_req, res) => {
    res.json({
      devices: getPublicRegisteredDevices(),
    });
  });

  // ICE server discovery (reads optional TURN config strictly from server env)
  app.get('/api/ice-servers', (_req, res) => {
    const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ];

    if (process.env.TURN_URL) {
      const turnEntry: { urls: string; username?: string; credential?: string } = {
        urls: process.env.TURN_URL,
      };
      if (process.env.TURN_USERNAME) turnEntry.username = process.env.TURN_USERNAME;
      if (process.env.TURN_CREDENTIAL) turnEntry.credential = process.env.TURN_CREDENTIAL;
      iceServers.push(turnEntry);
    }

    res.json({
      iceServers,
      turnConfigured: Boolean(process.env.TURN_URL),
    });
  });

  // Diagnostic echo endpoint for measuring raw HTTP RTT
  app.post('/api/diagnostic/echo', (req, res) => {
    const clientTime = isPlainObject(req.body) && typeof req.body.t === 'number' ? req.body.t : null;
    res.json({
      t: clientTime,
      serverTime: Date.now(),
    });
  });

  // WebSocket signaling for WebRTC peer-to-peer PC remote control
  wss.on('connection', (ws: WebSocket, req) => {
    let currentPeer: PeerClient | null = null;
    const socketDeviceIds = new Set<string>();
    const remoteIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : undefined) ||
      req.socket.remoteAddress ||
      'unknown';

    const sendJson = (data: unknown) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(data));
      }
    };

    const sendError = (code: string, message: string) => {
      sendJson({
        type: 'signaling_error',
        payload: { code, message },
      });
    };

    const leaveCurrentRoom = () => {
      if (!currentPeer) return;
      const { roomId, id } = currentPeer;
      const room = rooms.get(roomId);
      if (room) {
        room.clients.delete(id);
        if (room.hostId === id) {
          room.hostId = undefined;
          broadcastToRoom(roomId, {
            type: 'host_disconnected',
            payload: { hostId: id, roomId },
          });
        }
        broadcastToRoom(roomId, {
          type: 'peer_left',
          payload: { peerId: id },
        });
        if (room.clients.size === 0) {
          rooms.delete(roomId);
          syncRegisteredDevicePin(roomId, false);
        }
      }
      currentPeer = null;
    };

    const cleanupSocket = () => {
      leaveCurrentRoom();
      if (socketDeviceIds.size > 0) {
        let changed = false;
        const now = Date.now();
        socketDeviceIds.forEach((deviceId) => {
          const rec = registeredDevices.get(deviceId);
          if (rec && rec.socket === ws) {
            rec.online = false;
            rec.socket = undefined;
            rec.lastSeen = now;
            changed = true;
          }
        });
        socketDeviceIds.clear();
        if (changed) {
          broadcastDeviceDirectory();
        }
      }
    };

    ws.on('message', (rawMessage: string | Buffer) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawMessage.toString());
      } catch {
        sendError('INVALID_JSON', 'Malformed signaling message.');
        return;
      }

      if (!isPlainObject(parsed) || typeof parsed.type !== 'string') {
        sendError('INVALID_MESSAGE', 'Signaling message must contain a valid type.');
        return;
      }

      const type = parsed.type;
      const payload = isPlainObject(parsed.payload) ? parsed.payload : {};

      if (type === 'ping') {
        const clientTimestamp = typeof payload.timestamp === 'number' ? payload.timestamp : Date.now();
        sendJson({
          type: 'pong',
          payload: { clientTimestamp, serverTimestamp: Date.now() },
        });
        return;
      }

      if (type === 'get_devices') {
        sendJson({
          type: 'device_directory',
          payload: { devices: getPublicRegisteredDevices() },
        });
        return;
      }

      if (type === 'register_device') {
        const deviceId = typeof payload.deviceId === 'string' ? payload.deviceId.trim().toUpperCase() : '';
        if (!ROOM_ID_REGEX.test(deviceId)) {
          sendError('INVALID_DEVICE_ID', 'PC ID must be 3–32 characters (letters, numbers, - or _).');
          return;
        }

        const name = sanitizeText(payload.name, 48, 'Workstation');
        const os = sanitizeText(payload.os, 64, 'Unknown OS');
        const browser = sanitizeText(payload.browser, 48, 'Web Browser');
        const deviceType = payload.deviceType === 'mobile' ? 'mobile' : 'desktop';
        const providedToken = typeof payload.ownerToken === 'string' ? payload.ownerToken.trim() : '';
        const previousDeviceId =
          typeof payload.previousDeviceId === 'string' ? payload.previousDeviceId.trim().toUpperCase() : '';

        pruneRegisteredDevices();
        const existing = registeredDevices.get(deviceId);
        const now = Date.now();
        let activeOwnerToken = providedToken;
        let record: RegisteredDeviceRecord;

        if (existing) {
          const hasMatchingToken = providedToken ? verifyToken(providedToken, existing.ownerTokenHash) : false;
          if (!hasMatchingToken) {
            sendError('DEVICE_ID_IN_USE', 'This PC ID is already registered. Choose or generate a different PC ID.');
            return;
          }
          existing.name = name;
          existing.os = os;
          existing.browser = browser;
          existing.deviceType = deviceType;
          existing.roomId = deviceId;
          existing.hasPin = rooms.get(deviceId)?.hasPin ?? existing.hasPin;
          existing.online = true;
          existing.lastSeen = now;
          existing.socket = ws;
          record = existing;
        } else {
          if (registeredDevices.size >= MAX_REGISTERED_DEVICES) {
            let oldestOfflineId: string | null = null;
            let oldestOfflineTime = Infinity;
            for (const [id, rec] of registeredDevices.entries()) {
              if (!rec.online && rec.lastSeen < oldestOfflineTime) {
                oldestOfflineTime = rec.lastSeen;
                oldestOfflineId = id;
              }
            }
            if (oldestOfflineId) {
              registeredDevices.delete(oldestOfflineId);
            } else {
              sendError('REGISTRY_FULL', 'Device registry is currently full. Please try again later.');
              return;
            }
          }

          activeOwnerToken = crypto.randomBytes(16).toString('hex');
          record = {
            deviceId,
            name,
            os,
            browser,
            deviceType,
            roomId: deviceId,
            hasPin: rooms.get(deviceId)?.hasPin ?? false,
            online: true,
            lastSeen: now,
            registeredAt: now,
            ownerTokenHash: hashToken(activeOwnerToken),
            socket: ws,
          };
          registeredDevices.set(deviceId, record);
        }

        // Clean up previous PC ID owned by this socket when changing PC ID
        if (previousDeviceId && previousDeviceId !== deviceId) {
          const prevRecord = registeredDevices.get(previousDeviceId);
          if (
            prevRecord &&
            (prevRecord.socket === ws ||
              (providedToken && verifyToken(providedToken, prevRecord.ownerTokenHash)))
          ) {
            registeredDevices.delete(previousDeviceId);
            socketDeviceIds.delete(previousDeviceId);
          }
        }

        socketDeviceIds.add(deviceId);

        sendJson({
          type: 'device_registered',
          payload: {
            device: toPublicDevice(record),
            ownerToken: activeOwnerToken,
          },
        });
        broadcastDeviceDirectory();
        return;
      }

      if (type === 'unregister_device') {
        const deviceId = typeof payload.deviceId === 'string' ? payload.deviceId.trim().toUpperCase() : '';
        if (!ROOM_ID_REGEX.test(deviceId)) {
          sendError('INVALID_DEVICE_ID', 'Invalid PC ID.');
          return;
        }
        const providedToken = typeof payload.ownerToken === 'string' ? payload.ownerToken.trim() : '';
        const existing = registeredDevices.get(deviceId);
        if (!existing) {
          socketDeviceIds.delete(deviceId);
          sendJson({ type: 'device_unregistered', payload: { deviceId } });
          return;
        }
        if (!verifyToken(providedToken, existing.ownerTokenHash)) {
          sendError('UNAUTHORIZED', 'You do not have permission to unregister this PC ID.');
          return;
        }
        registeredDevices.delete(deviceId);
        socketDeviceIds.delete(deviceId);
        sendJson({ type: 'device_unregistered', payload: { deviceId } });
        broadcastDeviceDirectory();
        return;
      }

      if (type === 'leave_room') {
        leaveCurrentRoom();
        return;
      }

      if (type === 'join_room') {
        const rawRoomId = typeof payload.roomId === 'string' ? payload.roomId.trim().toUpperCase() : '';
        if (!ROOM_ID_REGEX.test(rawRoomId)) {
          sendError('INVALID_ROOM_ID', 'Room ID must be 3–32 characters (letters, numbers, - or _).');
          return;
        }

        const role: ConnectionRole = payload.role === 'host' ? 'host' : 'client';
        const pin = typeof payload.pin === 'string' ? payload.pin.trim().slice(0, 32) : '';
        const name = sanitizeText(payload.name, 64, role === 'host' ? 'Host PC' : 'Remote Client');
        const os = sanitizeText(payload.os, 64, 'Unknown OS');
        const browser = sanitizeText(payload.browser, 48, 'Web Browser');
        const deviceType = payload.deviceType === 'mobile' ? 'mobile' : 'desktop';

        const rateKey = `${remoteIp}:${rawRoomId}`;
        const rateEntry = pinRateLimits.get(rateKey) || { attempts: 0, lockedUntil: 0 };

        if (Date.now() < rateEntry.lockedUntil) {
          const waitSec = Math.ceil((rateEntry.lockedUntil - Date.now()) / 1000);
          sendError('PIN_RATE_LIMITED', `Too many failed PIN attempts. Retry in ${waitSec}s.`);
          return;
        }

        let room = rooms.get(rawRoomId);

        if (role === 'client') {
          if (!room) {
            room = {
              id: rawRoomId,
              hasPin: false,
              permissions: {
                allowControl: true,
                allowFileTransfer: true,
                allowClipboard: true,
              },
              clients: new Map(),
              createdAt: Date.now(),
            };
            rooms.set(rawRoomId, room);
          } else if (room.hasPin && room.pinSalt && room.pinHash) {
            if (!pin || !verifyPin(pin, room.pinSalt, room.pinHash)) {
              rateEntry.attempts += 1;
              if (rateEntry.attempts >= MAX_PIN_ATTEMPTS) {
                rateEntry.lockedUntil = Date.now() + PIN_LOCK_MS;
                rateEntry.attempts = 0;
              }
              pinRateLimits.set(rateKey, rateEntry);
              sendError('INVALID_PIN', 'Invalid or missing session PIN for this room.');
              return;
            }
            pinRateLimits.delete(rateKey);
          }
        } else {
          // Host creates or updates only if no other active host holds this room
          if (!room) {
            const salt = pin ? crypto.randomBytes(16).toString('hex') : undefined;
            const pinHash = pin && salt ? hashPin(pin, salt).toString('hex') : undefined;
            const perms = isPlainObject(payload.permissions) ? payload.permissions : {};

            room = {
              id: rawRoomId,
              hasPin: Boolean(pin),
              pinSalt: salt,
              pinHash,
              permissions: {
                allowControl: perms.allowControl !== false,
                allowFileTransfer: perms.allowFileTransfer !== false,
                allowClipboard: perms.allowClipboard !== false,
              },
              clients: new Map(),
              createdAt: Date.now(),
            };
            rooms.set(rawRoomId, room);
            syncRegisteredDevicePin(rawRoomId, room.hasPin);
          } else {
            const activeHostExists = Boolean(room.hostId && room.clients.has(room.hostId));
            const isSameHost = Boolean(currentPeer && currentPeer.roomId === rawRoomId && room.hostId === currentPeer.id);
            if (activeHostExists && !isSameHost) {
              sendError('HOST_ALREADY_ACTIVE', 'Another Host is already active in this room.');
              return;
            }

            if (pin) {
              const salt = crypto.randomBytes(16).toString('hex');
              room.pinSalt = salt;
              room.pinHash = hashPin(pin, salt).toString('hex');
              room.hasPin = true;
            } else if (payload.clearPin === true) {
              room.pinSalt = undefined;
              room.pinHash = undefined;
              room.hasPin = false;
            }
            if (isPlainObject(payload.permissions)) {
              room.permissions = {
                allowControl: payload.permissions.allowControl !== false,
                allowFileTransfer: payload.permissions.allowFileTransfer !== false,
                allowClipboard: payload.permissions.allowClipboard !== false,
              };
            }
            syncRegisteredDevicePin(rawRoomId, room.hasPin);
          }
        }

        // If the same host is updating settings in the same room, don't tear down its peer identity
        if (currentPeer && currentPeer.roomId === rawRoomId && currentPeer.role === 'host' && role === 'host') {
          currentPeer.name = name;
          sendJson({
            type: 'joined_room',
            payload: {
              clientId: currentPeer.id,
              roomId: rawRoomId,
              role: currentPeer.role,
              hasPin: room.hasPin,
              permissions: room.permissions,
              hostConnected: true,
              peers: Array.from(room.clients.values()).map((p) => ({
                id: p.id,
                name: p.name,
                role: p.role,
                os: p.os,
                browser: p.browser,
                deviceType: p.deviceType,
                joinedAt: p.joinedAt,
              })),
            },
          });
          broadcastToRoom(rawRoomId, {
            type: 'permissions_updated',
            payload: room.permissions,
          }, currentPeer.id);
          return;
        }

        // Leave any previous room before joining new one
        if (currentPeer) {
          leaveCurrentRoom();
        }

        const clientId = 'peer_' + crypto.randomBytes(6).toString('hex');
        currentPeer = {
          ws,
          id: clientId,
          roomId: rawRoomId,
          role,
          name,
          os,
          browser,
          deviceType,
          joinedAt: Date.now(),
          failedPinAttempts: 0,
          pinLockedUntil: 0,
        };

        if (role === 'host') {
          room.hostId = clientId;
        }

        room.clients.set(clientId, currentPeer);

        sendJson({
          type: 'joined_room',
          payload: {
            clientId,
            roomId: rawRoomId,
            role: currentPeer.role,
            hasPin: room.hasPin,
            permissions: room.permissions,
            hostConnected: Boolean(room.hostId && room.clients.has(room.hostId)),
            peers: Array.from(room.clients.values()).map((p) => ({
              id: p.id,
              name: p.name,
              role: p.role,
              os: p.os,
              browser: p.browser,
              deviceType: p.deviceType,
              joinedAt: p.joinedAt,
            })),
          },
        });

        broadcastToRoom(
          rawRoomId,
          {
            type: 'peer_joined',
            payload: {
              peer: {
                id: clientId,
                name: currentPeer.name,
                role: currentPeer.role,
                os: currentPeer.os,
                browser: currentPeer.browser,
                deviceType: currentPeer.deviceType,
                joinedAt: currentPeer.joinedAt,
              },
            },
          },
          clientId
        );
        return;
      }

      if (type === 'update_permissions') {
        if (!currentPeer || currentPeer.role !== 'host') {
          sendError('UNAUTHORIZED', 'Only the session Host can update permissions.');
          return;
        }
        const room = rooms.get(currentPeer.roomId);
        if (!room || room.hostId !== currentPeer.id) {
          sendError('UNAUTHORIZED', 'Only the active session Host can update permissions.');
          return;
        }
        room.permissions = {
          allowControl: payload.allowControl !== false,
          allowFileTransfer: payload.allowFileTransfer !== false,
          allowClipboard: payload.allowClipboard !== false,
        };
        broadcastToRoom(currentPeer.roomId, {
          type: 'permissions_updated',
          payload: room.permissions,
        });
        return;
      }

      if (ALLOWED_RELAY_TYPES.has(type)) {
        if (!currentPeer || !currentPeer.roomId) {
          sendError('NOT_IN_ROOM', 'Join a room before sending signaling or control messages.');
          return;
        }

        const room = rooms.get(currentPeer.roomId);
        if (!room) return;

        // Enforce host-configured room permissions on the signaling relay
        if (
          (type === 'remote_input' || type === 'session_command' || type === 'remote_window_focus') &&
          !room.permissions.allowControl
        ) {
          sendError('PERMISSION_DENIED', 'Remote input control is disabled by the Host.');
          return;
        }
        if (type === 'remote_input') {
          if (typeof payload.type !== 'string' || !ALLOWED_REMOTE_INPUT_TYPES.has(payload.type)) {
            sendError('INVALID_INPUT_EVENT', 'Unsupported or malformed remote input event.');
            return;
          }
        }
        if (
          (type === 'file_transfer_meta' || type === 'file_transfer_chunk' || type === 'file_transfer_cancel') &&
          !room.permissions.allowFileTransfer
        ) {
          sendError('PERMISSION_DENIED', 'File transfer is disabled by the Host.');
          return;
        }
        if (type === 'file_transfer_meta') {
          if (
            typeof payload.id !== 'string' ||
            typeof payload.name !== 'string' ||
            typeof payload.size !== 'number' ||
            !Number.isFinite(payload.size) ||
            payload.size < 0 ||
            payload.size > MAX_FILE_SIZE_BYTES ||
            !Number.isInteger(payload.totalChunks) ||
            payload.totalChunks < 1 ||
            payload.totalChunks > MAX_FILE_CHUNKS
          ) {
            sendError('INVALID_FILE_META', 'Invalid or oversized file transfer metadata.');
            return;
          }
        }
        if (type === 'file_transfer_chunk') {
          if (
            typeof payload.id !== 'string' ||
            !Number.isInteger(payload.index) ||
            payload.index < 0 ||
            payload.index >= MAX_FILE_CHUNKS ||
            typeof payload.data !== 'string'
          ) {
            sendError('INVALID_FILE_CHUNK', 'Malformed file transfer chunk.');
            return;
          }
        }
        if (type === 'remote_clipboard' && !room.permissions.allowClipboard) {
          sendError('PERMISSION_DENIED', 'Clipboard synchronization is disabled by the Host.');
          return;
        }

        const targetId = typeof payload.targetId === 'string' ? payload.targetId : undefined;
        if (targetId) {
          const targetPeer = room.clients.get(targetId);
          if (targetPeer && targetPeer.ws.readyState === WebSocket.OPEN) {
            targetPeer.ws.send(
              JSON.stringify({
                type,
                senderId: currentPeer.id,
                payload,
              })
            );
          }
        } else {
          broadcastToRoom(
            currentPeer.roomId,
            {
              type,
              senderId: currentPeer.id,
              payload,
            },
            currentPeer.id
          );
        }
        return;
      }

      sendError('UNSUPPORTED_TYPE', `Unsupported signaling message type: ${type}`);
    });

    ws.on('error', (err) => {
      console.warn('WebSocket client error:', err.message);
      cleanupSocket();
    });

    ws.on('close', () => {
      cleanupSocket();
    });
  });

  wss.on('error', (err) => {
    console.error('WebSocketServer error:', err.message);
  });

  function broadcastToRoom(roomId: string, message: unknown, excludePeerId?: string) {
    const room = rooms.get(roomId);
    if (!room) return;
    const data = JSON.stringify(message);
    room.clients.forEach((client) => {
      if (client.id !== excludePeerId && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(data);
      }
    });
  }

  function broadcastDeviceDirectory() {
    const data = JSON.stringify({
      type: 'device_directory',
      payload: { devices: getPublicRegisteredDevices() },
    });
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    });
  }

  function syncRegisteredDevicePin(roomId: string, hasPin: boolean) {
    const record = registeredDevices.get(roomId);
    if (!record || record.hasPin === hasPin) return;
    record.hasPin = hasPin;
    broadcastDeviceDirectory();
  }

  // Vite middleware in dev or static files in production
  if (process.env.NODE_ENV !== 'production') {
    const devAllowedHosts: string[] = ['.run.app'];
    if (process.env.APP_URL) {
      try {
        devAllowedHosts.push(new URL(process.env.APP_URL).hostname);
      } catch {
        // Ignore malformed APP_URL
      }
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: devAllowedHosts,
        ws: {
          server,
          path: '/__vite_ws',
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`AeroDesk Pro Server running on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
