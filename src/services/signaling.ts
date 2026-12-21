import { ConnectionRole, RemoteInputEvent, RoomPermissions } from '../types/remote';

export type SignalingConnectionState = 'connecting' | 'connected' | 'disconnected' | 'error';

export interface SignalingMessage {
  type: string;
  payload: any;
  senderId?: string;
}

type MessageHandler = (data: SignalingMessage) => void;
type StateHandler = (state: SignalingConnectionState, latencyMs: number) => void;

export function detectDeviceEnvironment(): {
  os: string;
  browser: string;
  deviceType: 'desktop' | 'mobile';
} {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  let os = 'Unknown OS';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS / iPadOS';
  else if (/Windows NT 10\.0|Windows/i.test(ua)) os = 'Windows 10/11';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Web Browser';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Google Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Mozilla Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  const deviceType: 'desktop' | 'mobile' = /Android|iPhone|iPad|iPod|Mobile/i.test(ua)
    ? 'mobile'
    : 'desktop';

  return { os, browser, deviceType };
}

class SignalingService {
  private ws: WebSocket | null = null;
  private handlers: Set<MessageHandler> = new Set();
  private stateHandlers: Set<StateHandler> = new Set();
  private state: SignalingConnectionState = 'disconnected';
  private currentRoomId = '';
  private currentRole: ConnectionRole = 'host';
  private currentName = 'Workstation';
  private currentPin = '';
  private currentPermissions: RoomPermissions = {
    allowControl: true,
    allowFileTransfer: true,
    allowClipboard: true,
  };
  private registeredDevice: {
    deviceId: string;
    name: string;
    ownerToken?: string;
  } | null = null;
  private pingInterval: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private manualDisconnect = false;
  public latencyMs = 0;

  private updateState(nextState: SignalingConnectionState) {
    this.state = nextState;
    this.stateHandlers.forEach((h) => h(this.state, this.latencyMs));
  }

  connect(): Promise<void> {
    this.manualDisconnect = false;
    return new Promise((resolve) => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.updateState('connected');
        resolve();
        return;
      }

      if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
        const checkOpen = () => {
          resolve();
        };
        this.ws.addEventListener('open', checkOpen, { once: true });
        this.ws.addEventListener('error', checkOpen, { once: true });
        return;
      }

      this.updateState('connecting');
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;

      try {
        this.ws = new WebSocket(wsUrl);

        this.ws.onopen = () => {
          this.reconnectAttempt = 0;
          this.updateState('connected');
          this.startPing();
          // Immediate initial RTT ping
          this.sendPing();
          resolve();
        };

        this.ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data) as SignalingMessage;
            if (data.type === 'pong') {
              const now = Date.now();
              const sentTime = typeof data.payload?.clientTimestamp === 'number' ? data.payload.clientTimestamp : now;
              this.latencyMs = Math.max(1, now - sentTime);
              this.stateHandlers.forEach((h) => h(this.state, this.latencyMs));
            }
            this.handlers.forEach((h) => h(data));
          } catch (e) {
            console.error('Failed to parse signaling message', e);
          }
        };

        this.ws.onclose = () => {
          this.stopPing();
          this.updateState('disconnected');
          if (!this.manualDisconnect && !this.reconnectTimer) {
            const delay = Math.min(10000, 1500 * Math.pow(1.5, this.reconnectAttempt));
            this.reconnectAttempt += 1;
            this.reconnectTimer = setTimeout(() => {
              this.reconnectTimer = null;
              this.connect().then(() => {
                this.requestDevices();
                if (this.registeredDevice) {
                  this.registerDevice(
                    this.registeredDevice.deviceId,
                    this.registeredDevice.name,
                    this.registeredDevice.ownerToken
                  );
                }
                if (this.currentRoomId) {
                  this.joinRoom(
                    this.currentRoomId,
                    this.currentRole,
                    this.currentName,
                    this.currentPin,
                    this.currentPermissions
                  );
                }
              });
            }, delay);
          }
        };

        this.ws.onerror = () => {
          this.updateState('error');
          resolve();
        };
      } catch (err) {
        console.error('Failed to instantiate WebSocket', err);
        this.updateState('error');
        resolve();
      }
    });
  }

  private sendPing() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'ping', payload: { timestamp: Date.now() } }));
    }
  }

  private startPing() {
    this.stopPing();
    this.pingInterval = setInterval(() => {
      this.sendPing();
    }, 3000);
  }

  private stopPing() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  joinRoom(
    roomId: string,
    role: ConnectionRole,
    name: string,
    pin = '',
    permissions?: RoomPermissions
  ) {
    this.currentRoomId = roomId.trim().toUpperCase();
    this.currentRole = role;
    this.currentName = name;
    this.currentPin = pin;
    if (permissions) {
      this.currentPermissions = permissions;
    }

    const env = detectDeviceEnvironment();
    this.send('join_room', {
      roomId: this.currentRoomId,
      role,
      name,
      pin,
      clearPin: role === 'host' && !pin,
      permissions: this.currentPermissions,
      os: env.os,
      browser: env.browser,
      deviceType: env.deviceType,
    });
  }

  leaveRoom() {
    this.currentRoomId = '';
    this.currentPin = '';
    this.send('leave_room', {});
  }

  disconnect() {
    this.manualDisconnect = true;
    this.currentRoomId = '';
    this.currentPin = '';
    this.registeredDevice = null;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopPing();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    this.updateState('disconnected');
  }

  updatePermissions(permissions: RoomPermissions) {
    this.currentPermissions = permissions;
    this.send('update_permissions', permissions);
  }

  setRegisteredDeviceState(deviceId: string, name: string, ownerToken?: string) {
    this.registeredDevice = {
      deviceId: deviceId.trim().toUpperCase(),
      name,
      ownerToken,
    };
  }

  clearRegisteredDevice() {
    this.registeredDevice = null;
  }

  registerDevice(
    deviceId: string,
    name: string,
    ownerToken?: string,
    previousDeviceId?: string
  ) {
    const cleanId = deviceId.trim().toUpperCase();
    const env = detectDeviceEnvironment();
    return this.send('register_device', {
      deviceId: cleanId,
      name,
      ownerToken: ownerToken || '',
      previousDeviceId: previousDeviceId ? previousDeviceId.trim().toUpperCase() : '',
      os: env.os,
      browser: env.browser,
      deviceType: env.deviceType,
    });
  }

  unregisterDevice(deviceId: string, ownerToken?: string) {
    const cleanId = deviceId.trim().toUpperCase();
    return this.send('unregister_device', {
      deviceId: cleanId,
      ownerToken: ownerToken || '',
    });
  }

  requestDevices() {
    return this.send('get_devices', {});
  }

  send(type: string, payload: any, targetId?: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, payload: { ...payload, targetId } }));
      return true;
    }
    return false;
  }

  sendInput(event: RemoteInputEvent, targetId?: string) {
    return this.send('remote_input', event, targetId);
  }

  sendClipboard(text: string) {
    return this.send('remote_clipboard', { text, timestamp: Date.now() });
  }

  sendSessionCommand(command: string, code?: string) {
    return this.send('session_command', { command, code, timestamp: Date.now() });
  }

  onMessage(handler: MessageHandler) {
    this.handlers.add(handler);
    return () => {
      this.handlers.delete(handler);
    };
  }

  onStateChange(handler: StateHandler) {
    this.stateHandlers.add(handler);
    handler(this.state, this.latencyMs);
    return () => {
      this.stateHandlers.delete(handler);
    };
  }

  get connected(): boolean {
    return this.state === 'connected';
  }

  get connectionState(): SignalingConnectionState {
    return this.state;
  }
}

export const signalingService = new SignalingService();
