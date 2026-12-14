import { signalingService } from './signaling';
import {
  CaptureSurface,
  CodecCapabilityInfo,
  FileTransferItem,
  RemoteInputEvent,
  RoomPermissions,
  StreamQualityConfig,
  StreamStats,
} from '../types/remote';

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB secure cap for browser P2P transfers
const CHUNK_SIZE_BYTES = 24 * 1024; // 24 KB safe chunk for SCTP DataChannel & WS fallback
const MAX_FILE_CHUNKS = Math.ceil(MAX_FILE_SIZE_BYTES / CHUNK_SIZE_BYTES) + 2;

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

function isPlainObject(val: unknown): val is Record<string, any> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

interface IncomingFileBuffer {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  totalChunks: number;
  receivedChunks: (string | null)[];
  receivedCount: number;
}

function sanitizeFilename(name: string): string {
  const base = name.replace(/[\\/:"*?<>|\u0000-\u001F]/g, '_').trim();
  return base ? base.slice(0, 128) : 'transferred_file';
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export class WebRTCManager {
  private peerConnection: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private statsInterval: ReturnType<typeof setInterval> | null = null;
  private onRemoteStreamCallback: ((stream: MediaStream | null) => void) | null = null;
  private onStatsCallback: ((stats: StreamStats) => void) | null = null;
  private onInputReceivedCallback: ((event: RemoteInputEvent) => void) | null = null;
  private onDataMessageCallback: ((data: { type: string; payload: any }) => void) | null = null;
  private onCaptureEndedCallback: (() => void) | null = null;
  private onConnectionStateCallback: ((state: RTCPeerConnectionState | 'idle') => void) | null = null;
  private onFileTransferUpdateCallback: ((item: FileTransferItem) => void) | null = null;
  private onPermissionDeniedCallback:
    | ((action: 'control' | 'clipboard' | 'file_transfer', detail: string) => void)
    | null = null;

  private targetPeerId: string | null = null;
  private isInitiator = false;
  private pendingIceCandidates: RTCIceCandidateInit[] = [];
  private activeQuality: StreamQualityConfig | null = null;
  private controlAllowed = true;
  private fileTransferAllowed = true;
  private clipboardAllowed = true;
  private incomingFiles = new Map<string, IncomingFileBuffer>();
  private cancelledUploads = new Set<string>();

  private rtcConfig: RTCConfiguration = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  };

  constructor() {
    this.setupSignalingListeners();
    this.loadIceServers();
  }

  private async loadIceServers() {
    try {
      const res = await fetch('/api/ice-servers');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
          this.rtcConfig = { iceServers: data.iceServers };
        }
      }
    } catch {
      // Retain default STUN configuration if offline
    }
  }

  public isDisplayMediaSupported(): boolean {
    return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia);
  }

  public getSupportedVideoCodecs(): CodecCapabilityInfo[] {
    const codecs: CodecCapabilityInfo[] = [{ mimeType: 'auto', label: 'Auto (Browser Negotiated)' }];
    if (typeof RTCRtpSender === 'undefined' || typeof RTCRtpSender.getCapabilities !== 'function') {
      return codecs;
    }

    const caps = RTCRtpSender.getCapabilities('video');
    if (!caps?.codecs) return codecs;

    const seen = new Set<string>();
    for (const c of caps.codecs) {
      const mime = c.mimeType.toLowerCase();
      if (
        mime === 'video/rtx' ||
        mime === 'video/red' ||
        mime === 'video/ulpfec' ||
        mime === 'video/flexfec-03'
      ) {
        continue;
      }
      if (!seen.has(mime)) {
        seen.add(mime);
        const shortName = c.mimeType.replace(/^video\//i, '');
        codecs.push({
          mimeType: c.mimeType,
          label: shortName,
          sdpFmtpLine: c.sdpFmtpLine,
        });
      }
    }
    return codecs;
  }

  private setupSignalingListeners() {
    signalingService.onMessage(async ({ type, payload, senderId }) => {
      if (type === 'webrtc_offer') {
        if (!this.isInitiator && payload?.offer) {
          this.targetPeerId = senderId || null;
          await this.handleOffer(payload.offer);
        }
      } else if (type === 'webrtc_answer') {
        if (this.isInitiator && this.peerConnection && payload?.answer) {
          try {
            await this.peerConnection.setRemoteDescription(new RTCSessionDescription(payload.answer));
            await this.flushPendingIceCandidates();
          } catch (e) {
            console.warn('Error setting remote answer description', e);
          }
        }
      } else if (type === 'webrtc_ice_candidate') {
        if (payload?.candidate) {
          if (this.peerConnection && this.peerConnection.remoteDescription) {
            try {
              await this.peerConnection.addIceCandidate(new RTCIceCandidate(payload.candidate));
            } catch (e) {
              console.warn('Error adding ICE candidate', e);
            }
          } else {
            this.pendingIceCandidates.push(payload.candidate);
          }
        }
      } else if (
        type === 'remote_input' ||
        type === 'session_command' ||
        type === 'remote_window_focus' ||
        type === 'remote_clipboard' ||
        type === 'file_transfer_meta' ||
        type === 'file_transfer_chunk' ||
        type === 'file_transfer_cancel'
      ) {
        this.handleIncomingPeerMessage(type, payload, 'signaling');
      }
    });
  }

  private handleIncomingPeerMessage(
    type: string,
    payload: unknown,
    transport: 'datachannel' | 'signaling'
  ) {
    if (type === 'remote_input') {
      if (!isPlainObject(payload) || typeof payload.type !== 'string' || !ALLOWED_REMOTE_INPUT_TYPES.has(payload.type)) {
        return;
      }
      if (!this.isInitiator || !this.controlAllowed) {
        if (!this.controlAllowed) {
          this.onPermissionDeniedCallback?.(
            'control',
            `Rejected remote input "${payload.type}" over ${transport}: Allow Control is disabled.`
          );
        }
        return;
      }
      this.onInputReceivedCallback?.(payload as RemoteInputEvent);
      return;
    }

    if (type === 'session_command' || type === 'remote_window_focus') {
      if (!isPlainObject(payload)) return;
      if (!this.isInitiator || !this.controlAllowed) {
        if (!this.controlAllowed) {
          this.onPermissionDeniedCallback?.(
            'control',
            `Rejected ${type} over ${transport}: Allow Control is disabled.`
          );
        }
        return;
      }
      this.onDataMessageCallback?.({ type, payload });
      return;
    }

    if (type === 'remote_clipboard') {
      if (!isPlainObject(payload) || typeof payload.text !== 'string') return;
      if (!this.clipboardAllowed) {
        this.onPermissionDeniedCallback?.(
          'clipboard',
          `Rejected remote clipboard over ${transport}: Clipboard Sync is disabled.`
        );
        return;
      }
      this.onDataMessageCallback?.({ type, payload });
      return;
    }

    if (type === 'file_transfer_meta') {
      this.handleIncomingFileMeta(payload, transport);
      return;
    }

    if (type === 'file_transfer_chunk') {
      this.handleIncomingFileChunk(payload, transport);
      return;
    }

    if (type === 'file_transfer_cancel') {
      this.handleIncomingFileCancel(payload);
    }
  }

  private async flushPendingIceCandidates() {
    if (!this.peerConnection || !this.peerConnection.remoteDescription) return;
    const candidates = [...this.pendingIceCandidates];
    this.pendingIceCandidates = [];
    for (const candidate of candidates) {
      try {
        await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (e) {
        console.warn('Error flushing ICE candidate', e);
      }
    }
  }

  setRole(role: 'host' | 'client') {
    this.isInitiator = role === 'host';
  }

  setControlAllowed(allowed: boolean) {
    this.controlAllowed = allowed;
  }

  setClipboardAllowed(allowed: boolean) {
    this.clipboardAllowed = allowed;
  }

  setFileTransferAllowed(allowed: boolean) {
    this.fileTransferAllowed = allowed;
  }

  setPermissions(perms: RoomPermissions) {
    this.controlAllowed = perms.allowControl;
    this.fileTransferAllowed = perms.allowFileTransfer;
    this.clipboardAllowed = perms.allowClipboard;
  }

  getLocalStream(): MediaStream | null {
    return this.localStream;
  }

  getRemoteStream(): MediaStream | null {
    return this.remoteStream;
  }

  getCaptureTrackInfo(): { label: string; width?: number; height?: number; frameRate?: number; surface?: string } | null {
    const track = this.localStream?.getVideoTracks()[0];
    if (!track) return null;
    const settings = track.getSettings() as MediaTrackSettings & { displaySurface?: string };
    return {
      label: track.label || 'Captured Surface',
      width: settings.width,
      height: settings.height,
      frameRate: settings.frameRate ? Math.round(settings.frameRate) : undefined,
      surface: settings.displaySurface,
    };
  }

  // Host: Start capturing a screen, application window, or browser tab
  async startCapture(
    quality: StreamQualityConfig,
    surface: CaptureSurface = 'window'
  ): Promise<MediaStream> {
    if (!this.isDisplayMediaSupported()) {
      throw new Error('Screen and window capture (getDisplayMedia) is not supported in this browser.');
    }

    this.activeQuality = quality;
    const resolutionDims =
      quality.resolution === '1440p'
        ? { width: { ideal: 2560 }, height: { ideal: 1440 } }
        : quality.resolution === '1080p'
        ? { width: { ideal: 1920 }, height: { ideal: 1080 } }
        : quality.resolution === '720p'
        ? { width: { ideal: 1280 }, height: { ideal: 720 } }
        : {};

    const constraints: DisplayMediaStreamOptions = {
      video: {
        displaySurface: surface,
        frameRate: { ideal: quality.frameRate, max: quality.frameRate },
        ...resolutionDims,
      },
      audio: quality.enableAudio,
    };

    const stream = await navigator.mediaDevices.getDisplayMedia(constraints);
    this.localStream = stream;

    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.onended = () => {
        this.stopCapture();
        this.onCaptureEndedCallback?.();
      };
    }

    return stream;
  }

  stopCapture() {
    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => track.stop());
      this.localStream = null;
    }
  }

  async applyStreamQuality(quality: StreamQualityConfig) {
    this.activeQuality = quality;
    if (!this.peerConnection) return;

    const senders = this.peerConnection.getSenders();
    for (const sender of senders) {
      if (sender.track?.kind === 'video') {
        try {
          const params = sender.getParameters();
          if (!params.encodings || params.encodings.length === 0) {
            params.encodings = [{}];
          }
          params.encodings[0].maxBitrate = quality.bitrateMbps * 1_000_000;
          params.encodings[0].maxFramerate = quality.frameRate;
          if (quality.adaptiveQuality) {
            params.degradationPreference = 'maintain-framerate';
          }
          await sender.setParameters(params);
        } catch (err) {
          console.warn('Could not apply sender parameters:', err);
        }
      }
    }
  }

  private applyPreferredCodecPreference() {
    if (!this.peerConnection || !this.activeQuality) return;
    const preferred = this.activeQuality.preferredCodec;
    if (!preferred || preferred === 'auto') return;

    try {
      const caps = RTCRtpSender.getCapabilities('video');
      if (!caps) return;
      const matching = caps.codecs.filter(
        (c) => c.mimeType.toLowerCase() === preferred.toLowerCase()
      );
      if (matching.length === 0) return;

      const others = caps.codecs.filter(
        (c) => c.mimeType.toLowerCase() !== preferred.toLowerCase()
      );
      const transceivers = this.peerConnection.getTransceivers();
      for (const t of transceivers) {
        if (t.sender.track?.kind === 'video' && typeof t.setCodecPreferences === 'function') {
          t.setCodecPreferences([...matching, ...others]);
        }
      }
    } catch {
      // Browser may restrict setCodecPreferences on certain tracks
    }
  }

  // Initialize P2P connection as Host (streaming screen to remote client)
  async initHostConnection(targetPeerId?: string, quality?: StreamQualityConfig) {
    if (!this.localStream) return;
    if (quality) this.activeQuality = quality;
    this.isInitiator = true;
    this.targetPeerId = targetPeerId || this.targetPeerId || null;
    this.createPeerConnection();

    if (this.localStream && this.peerConnection) {
      this.localStream.getTracks().forEach((track) => {
        this.peerConnection!.addTrack(track, this.localStream!);
      });
      this.applyPreferredCodecPreference();
    }

    if (this.peerConnection) {
      this.dataChannel = this.peerConnection.createDataChannel('aero-control', {
        ordered: true,
        maxRetransmits: 0,
      });
      this.setupDataChannel(this.dataChannel);

      if (this.activeQuality) {
        await this.applyStreamQuality(this.activeQuality);
      }

      const offer = await this.peerConnection.createOffer({
        offerToReceiveAudio: false,
        offerToReceiveVideo: false,
      });
      await this.peerConnection.setLocalDescription(offer);

      signalingService.send('webrtc_offer', { offer }, this.targetPeerId || undefined);
    }

    this.startStatsMonitoring();
  }

  // Initialize P2P connection as Remote Client (receiving stream from host PC)
  async handleOffer(offer: RTCSessionDescriptionInit) {
    this.isInitiator = false;
    this.createPeerConnection();

    if (this.peerConnection) {
      await this.peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
      await this.flushPendingIceCandidates();
      const answer = await this.peerConnection.createAnswer();
      await this.peerConnection.setLocalDescription(answer);

      signalingService.send('webrtc_answer', { answer }, this.targetPeerId || undefined);
    }

    this.startStatsMonitoring();
  }

  private createPeerConnection() {
    if (this.peerConnection) {
      this.peerConnection.close();
    }
    this.pendingIceCandidates = [];

    this.peerConnection = new RTCPeerConnection(this.rtcConfig);

    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        signalingService.send(
          'webrtc_ice_candidate',
          { candidate: event.candidate },
          this.targetPeerId || undefined
        );
      }
    };

    this.peerConnection.onconnectionstatechange = () => {
      if (this.peerConnection) {
        this.onConnectionStateCallback?.(this.peerConnection.connectionState);
      }
    };

    this.peerConnection.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        this.remoteStream = event.streams[0];
        this.onRemoteStreamCallback?.(event.streams[0]);
      }
    };

    this.peerConnection.ondatachannel = (event) => {
      this.dataChannel = event.channel;
      this.setupDataChannel(this.dataChannel);
    };
  }

  private setupDataChannel(dc: RTCDataChannel) {
    dc.onopen = () => {
      // DataChannel ready for low-latency control and file packets
    };

    dc.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (!isPlainObject(msg) || typeof msg.type !== 'string') return;
        this.handleIncomingPeerMessage(msg.type, msg.payload, 'datachannel');
      } catch (e) {
        console.error('DataChannel parse error:', e);
      }
    };
  }

  sendInput(event: RemoteInputEvent): boolean {
    if (!this.controlAllowed || !ALLOWED_REMOTE_INPUT_TYPES.has(event.type)) {
      return false;
    }
    if (this.dataChannel && this.dataChannel.readyState === 'open') {
      this.dataChannel.send(JSON.stringify({ type: 'remote_input', payload: event }));
      return true;
    }
    return signalingService.sendInput(event, this.targetPeerId || undefined);
  }

  sendData(type: string, payload: any): boolean {
    if ((type === 'session_command' || type === 'remote_window_focus') && !this.controlAllowed) {
      return false;
    }
    if (type === 'remote_clipboard' && !this.clipboardAllowed) {
      return false;
    }
    if ((type === 'file_transfer_meta' || type === 'file_transfer_chunk') && !this.fileTransferAllowed) {
      return false;
    }
    if (this.dataChannel && this.dataChannel.readyState === 'open') {
      this.dataChannel.send(JSON.stringify({ type, payload }));
      return true;
    }
    return signalingService.send(type, payload, this.targetPeerId || undefined);
  }

  // Real chunked P2P file transfer with cancellation & 50MB validation
  async sendFile(file: File): Promise<FileTransferItem> {
    const id = 'file_' + Math.random().toString(36).substring(2, 10);
    const safeName = sanitizeFilename(file.name);

    if (!this.fileTransferAllowed) {
      const blocked: FileTransferItem = {
        id,
        name: safeName,
        size: file.size,
        mimeType: file.type || 'application/octet-stream',
        progress: 0,
        direction: 'upload',
        status: 'failed',
        timestamp: Date.now(),
        error: 'File transfer is disabled by the Host.',
      };
      this.onFileTransferUpdateCallback?.(blocked);
      return blocked;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      const failed: FileTransferItem = {
        id,
        name: safeName,
        size: file.size,
        mimeType: file.type || 'application/octet-stream',
        progress: 0,
        direction: 'upload',
        status: 'failed',
        timestamp: Date.now(),
        error: 'File exceeds the 50 MB browser P2P transfer limit.',
      };
      this.onFileTransferUpdateCallback?.(failed);
      return failed;
    }

    const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE_BYTES));
    const item: FileTransferItem = {
      id,
      name: safeName,
      size: file.size,
      mimeType: file.type || 'application/octet-stream',
      progress: 0,
      direction: 'upload',
      status: 'transferring',
      timestamp: Date.now(),
    };
    this.onFileTransferUpdateCallback?.(item);

    this.sendData('file_transfer_meta', {
      id,
      name: safeName,
      size: file.size,
      mimeType: item.mimeType,
      totalChunks,
    });

    let lastReportedProgress = -1;
    for (let index = 0; index < totalChunks; index++) {
      if (this.cancelledUploads.has(id)) {
        this.cancelledUploads.delete(id);
        this.sendData('file_transfer_cancel', { id });
        const cancelled: FileTransferItem = { ...item, status: 'cancelled' };
        this.onFileTransferUpdateCallback?.(cancelled);
        return cancelled;
      }

      const start = index * CHUNK_SIZE_BYTES;
      const end = Math.min(file.size, start + CHUNK_SIZE_BYTES);
      const slice = file.slice(start, end);
      const buffer = await slice.arrayBuffer();
      const data = arrayBufferToBase64(buffer);

      // Wait briefly if DataChannel buffer is getting full
      if (this.dataChannel && this.dataChannel.bufferedAmount > 512 * 1024) {
        await new Promise((r) => setTimeout(r, 40));
      }

      this.sendData('file_transfer_chunk', { id, index, data });

      const progress = Math.round(((index + 1) / totalChunks) * 100);
      if (progress !== lastReportedProgress || index + 1 === totalChunks) {
        lastReportedProgress = progress;
        this.onFileTransferUpdateCallback?.({
          ...item,
          progress,
          status: index + 1 === totalChunks ? 'completed' : 'transferring',
        });
      }

      // Yield to event loop so UI & cancel clicks remain responsive
      await new Promise((r) => setTimeout(r, 12));
    }

    const completed: FileTransferItem = {
      ...item,
      progress: 100,
      status: 'completed',
    };
    return completed;
  }

  cancelFileTransfer(id: string) {
    this.cancelledUploads.add(id);
    this.sendData('file_transfer_cancel', { id });
    if (this.incomingFiles.has(id)) {
      const buf = this.incomingFiles.get(id)!;
      this.incomingFiles.delete(id);
      this.onFileTransferUpdateCallback?.({
        id,
        name: buf.name,
        size: buf.size,
        mimeType: buf.mimeType,
        progress: Math.round((buf.receivedCount / buf.totalChunks) * 100),
        direction: 'download',
        status: 'cancelled',
        timestamp: Date.now(),
      });
    }
  }

  private handleIncomingFileMeta(payload: any, transport: 'datachannel' | 'signaling' = 'datachannel') {
    if (!this.fileTransferAllowed) {
      this.onPermissionDeniedCallback?.(
        'file_transfer',
        `Rejected incoming file metadata over ${transport}: File Transfer is disabled.`
      );
      return;
    }
    if (!payload || typeof payload.id !== 'string' || typeof payload.name !== 'string') return;
    if (this.incomingFiles.has(payload.id)) return;
    if (
      typeof payload.size !== 'number' ||
      !Number.isFinite(payload.size) ||
      payload.size < 0 ||
      payload.size > MAX_FILE_SIZE_BYTES
    ) {
      return;
    }
    const rawChunks = Number(payload.totalChunks);
    if (!Number.isInteger(rawChunks) || rawChunks < 1 || rawChunks > MAX_FILE_CHUNKS) {
      return;
    }

    const safeName = sanitizeFilename(payload.name);
    const totalChunks = rawChunks;

    this.incomingFiles.set(payload.id, {
      id: payload.id,
      name: safeName,
      size: payload.size,
      mimeType: typeof payload.mimeType === 'string' ? payload.mimeType : 'application/octet-stream',
      totalChunks,
      receivedChunks: new Array(totalChunks).fill(null),
      receivedCount: 0,
    });

    this.onFileTransferUpdateCallback?.({
      id: payload.id,
      name: safeName,
      size: payload.size,
      mimeType: typeof payload.mimeType === 'string' ? payload.mimeType : 'application/octet-stream',
      progress: 0,
      direction: 'download',
      status: 'transferring',
      timestamp: Date.now(),
    });
  }

  private handleIncomingFileChunk(payload: any, transport: 'datachannel' | 'signaling' = 'datachannel') {
    if (!this.fileTransferAllowed) {
      this.onPermissionDeniedCallback?.(
        'file_transfer',
        `Rejected incoming file chunk over ${transport}: File Transfer is disabled.`
      );
      return;
    }
    if (!payload || typeof payload.id !== 'string' || typeof payload.index !== 'number') return;
    const entry = this.incomingFiles.get(payload.id);
    if (!entry) return;

    if (
      !Number.isInteger(payload.index) ||
      payload.index < 0 ||
      payload.index >= entry.totalChunks ||
      typeof payload.data !== 'string'
    ) {
      return;
    }

    const prevProgress = Math.round((entry.receivedCount / entry.totalChunks) * 100);
    if (entry.receivedChunks[payload.index] === null) {
      entry.receivedChunks[payload.index] = payload.data;
      entry.receivedCount += 1;
    }

    const progress = Math.round((entry.receivedCount / entry.totalChunks) * 100);
    if (entry.receivedCount >= entry.totalChunks) {
      let totalBytes = 0;
      const parts = entry.receivedChunks.map((chunk) => {
        const arr = chunk ? base64ToUint8Array(chunk) : new Uint8Array(0);
        totalBytes += arr.byteLength;
        return arr;
      });
      this.incomingFiles.delete(payload.id);

      if (totalBytes !== entry.size) {
        this.onFileTransferUpdateCallback?.({
          id: entry.id,
          name: entry.name,
          size: entry.size,
          mimeType: entry.mimeType,
          progress: 100,
          direction: 'download',
          status: 'failed',
          timestamp: Date.now(),
          error: `Integrity check failed: expected ${entry.size} bytes, got ${totalBytes} bytes.`,
        });
        return;
      }

      const blob = new Blob(parts as BlobPart[], { type: entry.mimeType });
      const downloadUrl = URL.createObjectURL(blob);

      this.onFileTransferUpdateCallback?.({
        id: entry.id,
        name: entry.name,
        size: entry.size,
        mimeType: entry.mimeType,
        progress: 100,
        direction: 'download',
        status: 'completed',
        timestamp: Date.now(),
        downloadUrl,
      });
    } else if (progress !== prevProgress) {
      this.onFileTransferUpdateCallback?.({
        id: entry.id,
        name: entry.name,
        size: entry.size,
        mimeType: entry.mimeType,
        progress,
        direction: 'download',
        status: 'transferring',
        timestamp: Date.now(),
      });
    }
  }

  private handleIncomingFileCancel(payload: any) {
    if (!payload || typeof payload.id !== 'string') return;
    const entry = this.incomingFiles.get(payload.id);
    if (entry) {
      this.incomingFiles.delete(payload.id);
      this.onFileTransferUpdateCallback?.({
        id: entry.id,
        name: entry.name,
        size: entry.size,
        mimeType: entry.mimeType,
        progress: Math.round((entry.receivedCount / entry.totalChunks) * 100),
        direction: 'download',
        status: 'cancelled',
        timestamp: Date.now(),
      });
    }
  }

  private startStatsMonitoring() {
    this.stopStatsMonitoring();
    let prevInBytes = 0;
    let prevOutBytes = 0;
    let prevTimestamp = Date.now();

    this.statsInterval = setInterval(async () => {
      if (!this.peerConnection || !this.onStatsCallback) return;

      try {
        const stats = await this.peerConnection.getStats();
        let fps = 0;
        let inboundBitrateMbps = 0;
        let outboundBitrateMbps = 0;
        let latencyMs = signalingService.latencyMs;
        let resolution = '—';
        let codec = 'Negotiating';
        let packetLossPercent = 0;
        const codecMap = new Map<string, string>();

        stats.forEach((report) => {
          if (report.type === 'codec' && report.mimeType?.startsWith('video/')) {
            codecMap.set(report.id, report.mimeType.replace('video/', ''));
          }
        });

        const now = Date.now();
        const timeDiff = Math.max(0.1, (now - prevTimestamp) / 1000);

        stats.forEach((report) => {
          if (report.type === 'inbound-rtp' && report.kind === 'video') {
            if (typeof report.framesPerSecond === 'number') {
              fps = Math.round(report.framesPerSecond);
            }
            if (typeof report.bytesReceived === 'number') {
              if (prevInBytes > 0) {
                inboundBitrateMbps = Number(
                  (((report.bytesReceived - prevInBytes) * 8) / (timeDiff * 1_000_000)).toFixed(2)
                );
              }
              prevInBytes = report.bytesReceived;
            }
            if (report.frameWidth && report.frameHeight) {
              resolution = `${report.frameWidth}x${report.frameHeight}`;
            }
            if (report.codecId && codecMap.has(report.codecId)) {
              codec = codecMap.get(report.codecId)!;
            }
            if (typeof report.packetsLost === 'number' && typeof report.packetsReceived === 'number') {
              const total = report.packetsLost + report.packetsReceived;
              if (total > 0) {
                packetLossPercent = Number(((report.packetsLost / total) * 100).toFixed(2));
              }
            }
          }

          if (report.type === 'outbound-rtp' && report.kind === 'video') {
            if (typeof report.framesPerSecond === 'number' && fps === 0) {
              fps = Math.round(report.framesPerSecond);
            }
            if (typeof report.bytesSent === 'number') {
              if (prevOutBytes > 0) {
                outboundBitrateMbps = Number(
                  (((report.bytesSent - prevOutBytes) * 8) / (timeDiff * 1_000_000)).toFixed(2)
                );
              }
              prevOutBytes = report.bytesSent;
            }
            if (report.frameWidth && report.frameHeight && resolution === '—') {
              resolution = `${report.frameWidth}x${report.frameHeight}`;
            }
            if (report.codecId && codecMap.has(report.codecId) && codec === 'Negotiating') {
              codec = codecMap.get(report.codecId)!;
            }
          }

          if (report.type === 'candidate-pair' && report.state === 'succeeded' && report.currentRoundTripTime) {
            latencyMs = Math.round(report.currentRoundTripTime * 1000);
          }
        });

        prevTimestamp = now;

        // Adaptive quality reaction if enabled on Host when RTT spikes > 150ms or packet loss > 3%
        if (
          this.isInitiator &&
          this.activeQuality?.adaptiveQuality &&
          (latencyMs > 150 || packetLossPercent > 3)
        ) {
          const reducedBitrate = Math.max(2, Math.round(this.activeQuality.bitrateMbps * 0.7));
          this.applyStreamQuality({ ...this.activeQuality, bitrateMbps: reducedBitrate });
        }

        this.onStatsCallback({
          fps,
          latencyMs,
          inboundBitrateMbps: Math.max(0, inboundBitrateMbps),
          outboundBitrateMbps: Math.max(0, outboundBitrateMbps),
          packetLossPercent,
          codec,
          resolution,
          audioActive:
            Boolean(this.localStream?.getAudioTracks().length) ||
            Boolean(this.remoteStream?.getAudioTracks().length),
          connectionState: this.peerConnection.connectionState,
          iceConnectionState: this.peerConnection.iceConnectionState,
          iceGatheringState: this.peerConnection.iceGatheringState,
          signalingState: this.peerConnection.signalingState,
        });
      } catch {
        // Ignore transient stats error
      }
    }, 1000);
  }

  private stopStatsMonitoring() {
    if (this.statsInterval) {
      clearInterval(this.statsInterval);
      this.statsInterval = null;
    }
  }

  onRemoteStream(cb: (stream: MediaStream | null) => void) {
    this.onRemoteStreamCallback = cb;
  }

  onStats(cb: (stats: StreamStats) => void) {
    this.onStatsCallback = cb;
  }

  onInputReceived(cb: (event: RemoteInputEvent) => void) {
    this.onInputReceivedCallback = cb;
  }

  onDataMessage(cb: (data: { type: string; payload: any }) => void) {
    this.onDataMessageCallback = cb;
  }

  onCaptureEnded(cb: () => void) {
    this.onCaptureEndedCallback = cb;
  }

  onConnectionState(cb: (state: RTCPeerConnectionState | 'idle') => void) {
    this.onConnectionStateCallback = cb;
  }

  onFileTransferUpdate(cb: (item: FileTransferItem) => void) {
    this.onFileTransferUpdateCallback = cb;
  }

  onPermissionDenied(cb: (action: 'control' | 'clipboard' | 'file_transfer', detail: string) => void) {
    this.onPermissionDeniedCallback = cb;
  }

  disconnect() {
    this.stopStatsMonitoring();
    this.stopCapture();
    this.pendingIceCandidates = [];
    this.targetPeerId = null;
    this.incomingFiles.clear();
    if (this.dataChannel) {
      this.dataChannel.close();
      this.dataChannel = null;
    }
    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }
    this.remoteStream = null;
    this.onRemoteStreamCallback?.(null);
    this.onConnectionStateCallback?.('idle');
  }
}

export const webrtcManager = new WebRTCManager();
