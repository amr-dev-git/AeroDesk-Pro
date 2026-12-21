export type ConnectionRole = 'host' | 'client';

export type NavSection =
  | 'dashboard'
  | 'connect'
  | 'host'
  | 'devices'
  | 'sessions'
  | 'files'
  | 'clipboard'
  | 'virtual-desktop'
  | 'diagnostics'
  | 'logs'
  | 'settings';

export type CaptureSurface = 'monitor' | 'window' | 'browser';

export interface RoomPermissions {
  allowControl: boolean;
  allowFileTransfer: boolean;
  allowClipboard: boolean;
}

export interface StreamQualityConfig {
  resolution: 'auto' | '720p' | '1080p' | '1440p';
  frameRate: 15 | 30 | 60;
  bitrateMbps: number;
  preferredCodec: string;
  adaptiveQuality: boolean;
  enableAudio: boolean;
  captureCursor: boolean;
  allowControl: boolean;
  allowFileTransfer: boolean;
  allowClipboard: boolean;
}

export interface PeerInfo {
  id: string;
  name: string;
  role: ConnectionRole;
  os?: string;
  browser?: string;
  deviceType?: 'desktop' | 'mobile';
  joinedAt?: number;
}

export interface SavedDevice {
  id: string;
  name: string;
  os: string;
  browser: string;
  deviceType: 'desktop' | 'mobile';
  lastRoomId?: string;
  lastSeen: number;
  online: boolean;
  isCurrent?: boolean;
}

export interface RegisteredDevice {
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
  isCurrent?: boolean;
}

export interface SessionHistoryItem {
  id: string;
  roomId: string;
  role: ConnectionRole;
  peerName: string;
  startedAt: number;
  endedAt?: number;
  status: 'active' | 'completed' | 'failed';
  quality?: string;
}

export interface StreamStats {
  fps: number;
  latencyMs: number;
  inboundBitrateMbps: number;
  outboundBitrateMbps: number;
  packetLossPercent: number;
  codec: string;
  resolution: string;
  audioActive: boolean;
  connectionState: RTCPeerConnectionState | 'idle';
  iceConnectionState: RTCIceConnectionState | 'new';
  iceGatheringState: RTCIceGatheringState | 'new';
  signalingState: RTCSignalingState | 'stable';
}

export interface RemoteInputEvent {
  type: 'mousemove' | 'mousedown' | 'mouseup' | 'dblclick' | 'keydown' | 'keyup' | 'wheel' | 'text';
  x?: number; // Normalized 0-1
  y?: number; // Normalized 0-1
  button?: number;
  key?: string;
  code?: string;
  text?: string;
  altKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  metaKey?: boolean;
  deltaY?: number;
}

export interface FileTransferItem {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  progress: number;
  direction: 'upload' | 'download';
  status: 'pending' | 'transferring' | 'completed' | 'cancelled' | 'failed';
  timestamp: number;
  downloadUrl?: string;
  error?: string;
}

export interface ClipboardItem {
  id: string;
  text: string;
  direction: 'sent' | 'received';
  timestamp: number;
  peerName?: string;
}

export interface LogEntry {
  id: string;
  timestamp: number;
  level: 'info' | 'warn' | 'error' | 'success';
  source: 'Signaling' | 'WebRTC' | 'Security' | 'Input' | 'FileTransfer' | 'Clipboard' | 'System';
  message: string;
}

export interface CodecCapabilityInfo {
  mimeType: string;
  label: string;
  sdpFmtpLine?: string;
}
