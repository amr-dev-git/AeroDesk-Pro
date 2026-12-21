import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { FooterBar } from './components/FooterBar';
import { DashboardHome } from './components/DashboardHome';
import { RemoteSessionView } from './components/RemoteSessionView';
import { DevicesPanel } from './components/DevicesPanel';
import { FileTransferPanel } from './components/FileTransferPanel';
import { ClipboardPanel } from './components/ClipboardPanel';
import { VirtualDesktop } from './components/VirtualDesktop';
import { DiagnosticsPanel } from './components/DiagnosticsPanel';
import { LogsPanel } from './components/LogsPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AuthDashboard } from './components/AuthDashboard';
import { AeroLogo } from './components/AeroLogo';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import {
  auth,
  CloudUserDevice,
  deleteUserDevice,
  ensureUserProfile,
  loadUserDevices,
  saveUserDevice,
  updateUserProfileFields,
} from './services/firebase';
import {
  CaptureSurface,
  ClipboardItem,
  FileTransferItem,
  LogEntry,
  NavSection,
  PeerInfo,
  RegisteredDevice,
  SavedDevice,
  SessionHistoryItem,
  StreamQualityConfig,
  StreamStats,
} from './types/remote';
import {
  detectDeviceEnvironment,
  SignalingConnectionState,
  signalingService,
} from './services/signaling';
import { webrtcManager } from './services/webrtc';

const STORAGE_KEYS = {
  DEVICE_ID: 'aerodesk_device_id',
  DEVICE_NAME: 'aerodesk_device_name',
  DEVICE_OWNER_TOKEN: 'aerodesk_device_owner_token',
  DEVICE_REGISTERED: 'aerodesk_device_registered',
  SAVED_DEVICES: 'aerodesk_saved_devices',
  RECENT_SESSIONS: 'aerodesk_recent_sessions',
  STREAM_CONFIG: 'aerodesk_stream_config',
};

const VALID_ID_REGEX = /^[A-Z0-9_-]{3,32}$/;

function generatePcId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return `PC-${10000 + (arr[0] % 90000)}`;
  }
  return `PC-${Math.floor(10000 + Math.random() * 90000)}`;
}

function getOrCreateLocalDeviceId(): string {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.DEVICE_ID)?.trim().toUpperCase() || '';
    if (VALID_ID_REGEX.test(stored)) return stored;
    const next = generatePcId();
    localStorage.setItem(STORAGE_KEYS.DEVICE_ID, next);
    return next;
  } catch {
    return generatePcId();
  }
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const env = useMemo(() => detectDeviceEnvironment(), []);
  const displayMediaSupported = useMemo(() => webrtcManager.isDisplayMediaSupported(), []);
  const supportedCodecs = useMemo(() => webrtcManager.getSupportedVideoCodecs(), []);

  const initialParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const urlRoom = initialParams.get('room')?.trim().toUpperCase() || '';
  const urlRole = initialParams.get('role') === 'client' ? 'client' : 'host';

  const [activeSection, setActiveSection] = useState<NavSection>(urlRoom ? 'sessions' : 'dashboard');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [verifiedEmailFlag, setVerifiedEmailFlag] = useState(false);
  const [cloudDevices, setCloudDevices] = useState<CloudUserDevice[]>([]);

  const [deviceId, setDeviceId] = useState<string>(() => getOrCreateLocalDeviceId());
  const [deviceOwnerToken, setDeviceOwnerToken] = useState<string>(
    () => localStorage.getItem(STORAGE_KEYS.DEVICE_OWNER_TOKEN) || ''
  );
  const [isDeviceRegistered, setIsDeviceRegistered] = useState<boolean>(
    () => localStorage.getItem(STORAGE_KEYS.DEVICE_REGISTERED) === 'true'
  );
  const [registeredDevices, setRegisteredDevices] = useState<RegisteredDevice[]>([]);
  const [registrationError, setRegistrationError] = useState<string | null>(null);

  const [deviceName, setDeviceName] = useState<string>(() => {
    return (
      localStorage.getItem(STORAGE_KEYS.DEVICE_NAME) ||
      (env.deviceType === 'mobile' ? `${env.os} Mobile` : `${env.os} Workstation`)
    );
  });

  const [config, setConfig] = useState<StreamQualityConfig>(() =>
    safeReadJson<StreamQualityConfig>(STORAGE_KEYS.STREAM_CONFIG, {
      resolution: '1080p',
      frameRate: 30,
      bitrateMbps: 12,
      preferredCodec: 'auto',
      adaptiveQuality: true,
      enableAudio: false,
      captureCursor: true,
      allowControl: true,
      allowFileTransfer: true,
      allowClipboard: true,
    })
  );

  const [role, setRole] = useState<'host' | 'client'>(urlRoom ? urlRole : 'host');
  const [roomId, setRoomId] = useState<string>(() => urlRoom || deviceId);
  const [hostPin, setHostPin] = useState('');
  const [captureSurface, setCaptureSurface] = useState<CaptureSurface>('monitor');

  const [signalingState, setSignalingState] = useState<SignalingConnectionState>('connecting');
  const [signalingLatencyMs, setSignalingLatencyMs] = useState<number>(0);

  const [peers, setPeers] = useState<PeerInfo[]>([]);
  const [isHosting, setIsHosting] = useState(false);
  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const [stats, setStats] = useState<StreamStats>({
    fps: 0,
    latencyMs: 0,
    inboundBitrateMbps: 0,
    outboundBitrateMbps: 0,
    packetLossPercent: 0,
    codec: 'Auto',
    resolution: '—',
    audioActive: false,
    connectionState: 'idle',
    iceConnectionState: 'new',
    iceGatheringState: 'new',
    signalingState: 'stable',
  });

  const [remoteCursor, setRemoteCursor] = useState<{ x: number; y: number } | null>(null);
  const [lastRemoteInputLabel, setLastRemoteInputLabel] = useState<string | null>(null);

  const [transfers, setTransfers] = useState<FileTransferItem[]>([]);
  const [clipboardHistory, setClipboardHistory] = useState<ClipboardItem[]>([]);
  const [savedDevices, setSavedDevices] = useState<SavedDevice[]>(() =>
    safeReadJson<SavedDevice[]>(STORAGE_KEYS.SAVED_DEVICES, [])
  );
  const [recentSessions, setRecentSessions] = useState<SessionHistoryItem[]>(() =>
    safeReadJson<SessionHistoryItem[]>(STORAGE_KEYS.RECENT_SESSIONS, [])
  );
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [notifications, setNotifications] = useState<LogEntry[]>([]);

  const roleRef = useRef(role);
  const roomIdRef = useRef(roomId);
  const configRef = useRef(config);
  const deviceNameRef = useRef(deviceName);
  const deviceIdRef = useRef(deviceId);
  const deviceOwnerTokenRef = useRef(deviceOwnerToken);
  const isDeviceRegisteredRef = useRef(isDeviceRegistered);
  const isHostingRef = useRef(isHosting);
  const hasRemoteStreamRef = useRef(hasRemoteStream);
  const authUserRef = useRef<User | null>(authUser);
  roleRef.current = role;
  roomIdRef.current = roomId;
  configRef.current = config;
  deviceNameRef.current = deviceName;
  deviceIdRef.current = deviceId;
  deviceOwnerTokenRef.current = deviceOwnerToken;
  isDeviceRegisteredRef.current = isDeviceRegistered;
  isHostingRef.current = isHosting;
  hasRemoteStreamRef.current = hasRemoteStream;
  authUserRef.current = authUser;

  const appendLog = useCallback(
    (level: LogEntry['level'], source: LogEntry['source'], message: string, notify = false) => {
      const entry: LogEntry = {
        id: 'log_' + Math.random().toString(36).substring(2, 10),
        timestamp: Date.now(),
        level,
        source,
        message,
      };
      setLogs((prev) => [entry, ...prev].slice(0, 200));
      if (notify || level === 'error' || level === 'warn') {
        setNotifications((prev) => [entry, ...prev].slice(0, 20));
      }
    },
    []
  );

  const recordSession = useCallback((targetRoom: string, sessionRole: 'host' | 'client', peerName: string) => {
    setRecentSessions((prev) => {
      const filtered = prev.filter((s) => !(s.roomId === targetRoom && s.role === sessionRole));
      const next: SessionHistoryItem[] = [
        {
          id: 'sess_' + Math.random().toString(36).substring(2, 9),
          roomId: targetRoom,
          role: sessionRole,
          peerName,
          startedAt: Date.now(),
          status: 'active' as const,
        },
        ...filtered,
      ].slice(0, 10);
      localStorage.setItem(STORAGE_KEYS.RECENT_SESSIONS, JSON.stringify(next));
      return next;
    });
  }, []);

  // Persist user preferences
  const handleChangeDeviceName = (name: string) => {
    setDeviceName(name);
    localStorage.setItem(STORAGE_KEYS.DEVICE_NAME, name);
    appendLog('info', 'System', `Local device renamed to "${name}".`);
    if (authUserRef.current?.emailVerified) {
      updateUserProfileFields(authUserRef.current.uid, { displayName: name }).catch(() => {});
    }
    if (isDeviceRegisteredRef.current) {
      signalingService.registerDevice(
        deviceIdRef.current,
        name,
        deviceOwnerTokenRef.current || undefined
      );
    }
  };

  const handleRegisterDevice = (name: string, desiredId: string) => {
    const cleanName = name.trim().slice(0, 48);
    const cleanId = desiredId.trim().toUpperCase();
    if (!VALID_ID_REGEX.test(cleanId)) {
      setRegistrationError('PC ID must be 3–32 characters (letters, numbers, - or _).');
      return;
    }
    setRegistrationError(null);
    const finalName = cleanName || deviceNameRef.current;
    setDeviceName(finalName);
    localStorage.setItem(STORAGE_KEYS.DEVICE_NAME, finalName);

    const prevId = isDeviceRegisteredRef.current && deviceIdRef.current !== cleanId ? deviceIdRef.current : undefined;
    const sent = signalingService.registerDevice(
      cleanId,
      finalName,
      deviceOwnerTokenRef.current || undefined,
      prevId
    );
    if (!sent) {
      setRegistrationError('Signaling server is offline. Reconnecting...');
    }
  };

  const handleUnregisterDevice = () => {
    setRegistrationError(null);
    const targetId = deviceIdRef.current;
    const uid = authUserRef.current?.uid;
    if (uid && authUserRef.current?.emailVerified) {
      deleteUserDevice(uid, targetId)
        .then(() => {
          setCloudDevices((prev) => prev.filter((d) => d.deviceId !== targetId));
        })
        .catch(() => {});
    }
    const sent = signalingService.unregisterDevice(
      targetId,
      deviceOwnerTokenRef.current || undefined
    );
    if (!sent) {
      setIsDeviceRegistered(false);
      setDeviceOwnerToken('');
      localStorage.removeItem(STORAGE_KEYS.DEVICE_REGISTERED);
      localStorage.removeItem(STORAGE_KEYS.DEVICE_OWNER_TOKEN);
      signalingService.clearRegisteredDevice();
    }
  };

  const handleSignOut = async () => {
    webrtcManager.disconnect();
    signalingService.disconnect();
    setIsHosting(false);
    setHasRemoteStream(false);
    setLocalStream(null);
    setRemoteStream(null);
    setPeers([]);
    setRegisteredDevices([]);
    setCloudDevices([]);
    setConnectionError(null);
    setRegistrationError(null);
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Sign out error:', err);
    }
  };

  const handleGenerateNewDeviceId = (autoSyncIfRegistered = false): string => {
    const nextId = generatePcId();
    setRegistrationError(null);
    if (!isDeviceRegisteredRef.current) {
      setDeviceId(nextId);
      localStorage.setItem(STORAGE_KEYS.DEVICE_ID, nextId);
      if (roleRef.current === 'host' && !isHostingRef.current && !hasRemoteStreamRef.current) {
        setRoomId(nextId);
        signalingService.joinRoom(nextId, 'host', deviceNameRef.current, '', {
          allowControl: configRef.current.allowControl,
          allowFileTransfer: configRef.current.allowFileTransfer,
          allowClipboard: configRef.current.allowClipboard,
        });
      }
      appendLog('info', 'System', `Generated new PC ID: ${nextId}`);
    } else if (autoSyncIfRegistered) {
      signalingService.registerDevice(
        nextId,
        deviceNameRef.current,
        deviceOwnerTokenRef.current || undefined,
        deviceIdRef.current
      );
    }
    return nextId;
  };

  const handleUpdateConfig = (next: StreamQualityConfig) => {
    setConfig(next);
    configRef.current = next;
    localStorage.setItem(STORAGE_KEYS.STREAM_CONFIG, JSON.stringify(next));
    webrtcManager.applyStreamQuality(next);
    webrtcManager.setPermissions({
      allowControl: next.allowControl,
      allowFileTransfer: next.allowFileTransfer,
      allowClipboard: next.allowClipboard,
    });
    if (roleRef.current === 'host') {
      signalingService.updatePermissions({
        allowControl: next.allowControl,
        allowFileTransfer: next.allowFileTransfer,
        allowClipboard: next.allowClipboard,
      });
    }
  };

  useEffect(() => {
    webrtcManager.setPermissions({
      allowControl: config.allowControl,
      allowFileTransfer: config.allowFileTransfer,
      allowClipboard: config.allowClipboard,
    });
  }, [config.allowControl, config.allowFileTransfer, config.allowClipboard]);

  // Auth state gate (Firebase Auth)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setVerifiedEmailFlag(Boolean(user?.emailVerified));
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const isAuthenticated = Boolean(authReady && authUser && (authUser.emailVerified || verifiedEmailFlag));
  const authenticatedUid = isAuthenticated ? authUser!.uid : '';

  // Load Firestore profile & saved registered PCs for the verified user
  useEffect(() => {
    if (!authenticatedUid || !authUser) return;
    let cancelled = false;

    (async () => {
      try {
        const profile = await ensureUserProfile(
          authUser,
          deviceNameRef.current,
          deviceIdRef.current
        );
        if (cancelled) return;
        const storedLocalName = localStorage.getItem(STORAGE_KEYS.DEVICE_NAME);
        if (!storedLocalName && profile.displayName) {
          setDeviceName(profile.displayName);
        }
        const saved = await loadUserDevices(authenticatedUid);
        if (cancelled) return;
        setCloudDevices(saved);
      } catch (err) {
        console.error('Failed to sync account data:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authenticatedUid, authUser]);

  // Initialize signaling & WebRTC callbacks only after verified sign-in
  useEffect(() => {
    if (!isAuthenticated) return;
    appendLog('info', 'System', `AeroDesk Pro initialized on ${env.os} (${env.browser}).`);
    webrtcManager.setPermissions({
      allowControl: configRef.current.allowControl,
      allowFileTransfer: configRef.current.allowFileTransfer,
      allowClipboard: configRef.current.allowClipboard,
    });

    const lastDeniedLogAt: Record<string, number> = {};

    const unsubState = signalingService.onStateChange((state, rtt) => {
      setSignalingState(state);
      setSignalingLatencyMs(rtt);
    });

    const unsubMessages = signalingService.onMessage((data) => {
      if (data.type === 'joined_room') {
        const list = (data.payload?.peers || []) as PeerInfo[];
        setPeers(list);
        setConnectionError(null);
        if (data.payload?.permissions && roleRef.current === 'client') {
          const nextPerms = {
            allowControl: data.payload.permissions.allowControl !== false,
            allowFileTransfer: data.payload.permissions.allowFileTransfer !== false,
            allowClipboard: data.payload.permissions.allowClipboard !== false,
          };
          webrtcManager.setPermissions(nextPerms);
          setConfig((prev) => ({
            ...prev,
            ...nextPerms,
          }));
        }
        appendLog('success', 'Signaling', `Joined room ${data.payload?.roomId} as ${data.payload?.role}.`, true);
      } else if (data.type === 'peer_joined') {
        const peer = data.payload?.peer as PeerInfo | undefined;
        if (peer) {
          setPeers((prev) => (prev.some((p) => p.id === peer.id) ? prev : [...prev, peer]));
          appendLog('info', 'Signaling', `${peer.name} (${peer.role}) joined room ${roomIdRef.current}.`, true);
          recordSession(roomIdRef.current, roleRef.current, peer.name);

          if (roleRef.current === 'host' && webrtcManager.getLocalStream()) {
            webrtcManager.initHostConnection(peer.id, configRef.current);
          }
        }
      } else if (data.type === 'peer_left') {
        const peerId = data.payload?.peerId;
        setPeers((prev) => prev.filter((p) => p.id !== peerId));
        setRemoteCursor(null);
        appendLog('warn', 'Signaling', 'A peer left the room.');
      } else if (data.type === 'host_disconnected') {
        setHasRemoteStream(false);
        setRemoteStream(null);
        appendLog('warn', 'WebRTC', 'Host ended the session or disconnected.', true);
      } else if (data.type === 'permissions_updated') {
        if (roleRef.current === 'client' && data.payload) {
          const nextPerms = {
            allowControl: data.payload.allowControl !== false,
            allowFileTransfer: data.payload.allowFileTransfer !== false,
            allowClipboard: data.payload.allowClipboard !== false,
          };
          webrtcManager.setPermissions(nextPerms);
          setConfig((prev) => ({
            ...prev,
            ...nextPerms,
          }));
          appendLog('info', 'Security', 'Host updated room permissions.');
        }
      } else if (data.type === 'device_directory') {
        const list = Array.isArray(data.payload?.devices) ? (data.payload.devices as RegisteredDevice[]) : [];
        setRegisteredDevices(
          list.map((d) => ({
            ...d,
            isCurrent: d.deviceId === deviceIdRef.current,
          }))
        );
      } else if (data.type === 'device_registered') {
        const reg = data.payload?.device as RegisteredDevice | undefined;
        const token = typeof data.payload?.ownerToken === 'string' ? data.payload.ownerToken : '';
        if (reg) {
          setDeviceId(reg.deviceId);
          setDeviceName(reg.name);
          setIsDeviceRegistered(true);
          setRegistrationError(null);
          localStorage.setItem(STORAGE_KEYS.DEVICE_ID, reg.deviceId);
          localStorage.setItem(STORAGE_KEYS.DEVICE_NAME, reg.name);
          localStorage.setItem(STORAGE_KEYS.DEVICE_REGISTERED, 'true');
          if (token) {
            setDeviceOwnerToken(token);
            localStorage.setItem(STORAGE_KEYS.DEVICE_OWNER_TOKEN, token);
            signalingService.setRegisteredDeviceState(reg.deviceId, reg.name, token);
          } else {
            signalingService.setRegisteredDeviceState(
              reg.deviceId,
              reg.name,
              deviceOwnerTokenRef.current || undefined
            );
          }
          setRegisteredDevices((prev) =>
            prev.map((d) => ({ ...d, isCurrent: d.deviceId === reg.deviceId }))
          );
          if (authUserRef.current?.emailVerified) {
            const uid = authUserRef.current.uid;
            saveUserDevice(uid, {
              deviceId: reg.deviceId,
              name: reg.name,
              os: reg.os,
              browser: reg.browser,
              deviceType: reg.deviceType,
              roomId: reg.roomId || reg.deviceId,
            })
              .then(() => loadUserDevices(uid))
              .then((list) => setCloudDevices(list))
              .catch(() => {});
            updateUserProfileFields(uid, { defaultDeviceId: reg.deviceId }).catch(() => {});
          }
          if (
            roleRef.current === 'host' &&
            !isHostingRef.current &&
            !hasRemoteStreamRef.current &&
            roomIdRef.current !== reg.deviceId
          ) {
            setRoomId(reg.deviceId);
            signalingService.joinRoom(reg.deviceId, 'host', reg.name, '', {
              allowControl: configRef.current.allowControl,
              allowFileTransfer: configRef.current.allowFileTransfer,
              allowClipboard: configRef.current.allowClipboard,
            });
          }
          appendLog('success', 'System', `Registered PC "${reg.name}" (${reg.deviceId}).`, true);
        }
      } else if (data.type === 'device_unregistered') {
        const unregId = typeof data.payload?.deviceId === 'string' ? data.payload.deviceId : deviceIdRef.current;
        setIsDeviceRegistered(false);
        setDeviceOwnerToken('');
        setRegistrationError(null);
        localStorage.removeItem(STORAGE_KEYS.DEVICE_REGISTERED);
        localStorage.removeItem(STORAGE_KEYS.DEVICE_OWNER_TOKEN);
        signalingService.clearRegisteredDevice();
        appendLog('info', 'System', `Unregistered PC ID ${unregId}.`);
      } else if (data.type === 'signaling_error') {
        const code = data.payload?.code || '';
        const msg = data.payload?.message || 'Signaling error occurred.';
        if (
          code === 'DEVICE_ID_IN_USE' ||
          code === 'INVALID_DEVICE_ID' ||
          code === 'REGISTRY_FULL'
        ) {
          setRegistrationError(msg);
          appendLog('error', 'Security', msg, true);
        } else {
          setConnectionError(msg);
          appendLog('error', 'Security', msg, true);
        }
      }
    });

    webrtcManager.onRemoteStream((stream) => {
      setRemoteStream(stream);
      setHasRemoteStream(Boolean(stream));
      if (stream) {
        appendLog('success', 'WebRTC', 'Receiving live peer media stream.', true);
      }
    });

    webrtcManager.onStats((newStats) => {
      setStats(newStats);
    });

    webrtcManager.onConnectionState((state) => {
      setStats((prev) => ({ ...prev, connectionState: state }));
      if (state === 'connected') {
        appendLog('success', 'WebRTC', 'Peer-to-peer connection established.');
      } else if (state === 'failed') {
        setConnectionError('WebRTC peer connection failed. Strict NAT/firewall may require a TURN relay.');
        appendLog('error', 'WebRTC', 'PeerConnection state transitioned to failed.');
      }
    });

    webrtcManager.onPermissionDenied((action, detail) => {
      const now = Date.now();
      if (now - (lastDeniedLogAt[action] || 0) > 2000) {
        lastDeniedLogAt[action] = now;
        appendLog('warn', 'Security', detail);
      }
    });

    webrtcManager.onInputReceived((event) => {
      if (roleRef.current !== 'host' || !configRef.current.allowControl) return;
      if (event.type === 'mousemove' && typeof event.x === 'number' && typeof event.y === 'number') {
        setRemoteCursor({ x: event.x, y: event.y });
      } else if (event.type === 'mousedown') {
        const btn = event.button === 2 ? 'Right Click' : 'Left Click';
        setLastRemoteInputLabel(`${btn} @ ${Math.round((event.x || 0) * 100)}%,${Math.round((event.y || 0) * 100)}%`);
      } else if (event.type === 'mouseup') {
        setLastRemoteInputLabel('Mouse Release');
      } else if (event.type === 'dblclick') {
        setLastRemoteInputLabel('Double Click');
      } else if (event.type === 'wheel') {
        setLastRemoteInputLabel(`Scroll (${Math.round(event.deltaY || 0)})`);
      } else if (event.type === 'keydown') {
        setLastRemoteInputLabel(`Key: ${event.key || event.code}`);
      } else if (event.type === 'keyup') {
        setLastRemoteInputLabel(`KeyUp: ${event.key || event.code}`);
      } else if (event.type === 'text' && event.text) {
        setLastRemoteInputLabel(`Text input (${event.text.length} chars)`);
      }
    });

    webrtcManager.onDataMessage(({ type, payload }) => {
      if (type === 'remote_clipboard' && typeof payload?.text === 'string') {
        if (!configRef.current.allowClipboard) return;
        setClipboardHistory((prev) => [
          {
            id: 'clip_' + Math.random().toString(36).substring(2, 9),
            text: payload.text,
            direction: 'received' as const,
            timestamp: Date.now(),
          },
          ...prev,
        ].slice(0, 30));
        appendLog('info', 'Clipboard', `Received clipboard snippet (${payload.text.length} chars).`, true);
      } else if (type === 'session_command' || type === 'remote_window_focus') {
        if (roleRef.current !== 'host' || !configRef.current.allowControl) return;
        const cmdLabel = typeof payload?.command === 'string' ? payload.command : 'Action';
        setLastRemoteInputLabel(`Command: ${cmdLabel}`);
        appendLog('info', 'Input', `Remote command: ${cmdLabel}`);
      }
    });

    webrtcManager.onFileTransferUpdate((item) => {
      setTransfers((prev) => {
        const idx = prev.findIndex((t) => t.id === item.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = item;
          return copy;
        }
        return [item, ...prev];
      });
      if (item.status === 'completed' && item.direction === 'download') {
        appendLog('success', 'FileTransfer', `Received file "${item.name}".`, true);
      }
    });

    webrtcManager.onCaptureEnded(() => {
      setIsHosting(false);
      setLocalStream(null);
      appendLog('info', 'WebRTC', 'Screen/window sharing stopped.');
    });

    signalingService.connect().then(() => {
      signalingService.requestDevices();
      if (isDeviceRegisteredRef.current) {
        signalingService.setRegisteredDeviceState(
          deviceIdRef.current,
          deviceNameRef.current,
          deviceOwnerTokenRef.current || undefined
        );
        signalingService.registerDevice(
          deviceIdRef.current,
          deviceNameRef.current,
          deviceOwnerTokenRef.current || undefined
        );
      }
      webrtcManager.setRole(roleRef.current);
      signalingService.joinRoom(
        roomIdRef.current,
        roleRef.current,
        deviceNameRef.current,
        '',
        {
          allowControl: configRef.current.allowControl,
          allowFileTransfer: configRef.current.allowFileTransfer,
          allowClipboard: configRef.current.allowClipboard,
        }
      );
    });

    return () => {
      unsubState();
      unsubMessages();
      webrtcManager.disconnect();
      signalingService.disconnect();
    };
  }, [appendLog, env.browser, env.os, isAuthenticated, recordSession]);

  const handleStartHosting = async () => {
    setConnectionError(null);
    try {
      setRole('host');
      webrtcManager.setRole('host');
      const stream = await webrtcManager.startCapture(config, captureSurface);
      setLocalStream(stream);
      setIsHosting(true);

      signalingService.joinRoom(roomId, 'host', deviceName, hostPin, {
        allowControl: config.allowControl,
        allowFileTransfer: config.allowFileTransfer,
        allowClipboard: config.allowClipboard,
      });

      await webrtcManager.initHostConnection(undefined, config);
      recordSession(roomId, 'host', 'Hosting Session');
      appendLog('success', 'WebRTC', `Started ${captureSurface} share in room ${roomId}.`, true);
      setActiveSection('sessions');
    } catch (err: any) {
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Screen or window capture permission was denied or cancelled.'
          : err?.message || 'Unable to start screen/window capture in this browser.';
      setConnectionError(msg);
      appendLog('error', 'WebRTC', msg, true);
    }
  };

  const handleStopHosting = () => {
    webrtcManager.disconnect();
    setIsHosting(false);
    setLocalStream(null);
    setRemoteCursor(null);
    appendLog('info', 'WebRTC', `Stopped hosting room ${roomId}.`);
  };

  const handleJoinRoom = (targetRoomId: string, pin: string) => {
    const cleanRoom = targetRoomId.trim().toUpperCase();
    if (!cleanRoom) return;
    setConnectionError(null);
    webrtcManager.disconnect();
    setIsHosting(false);
    setLocalStream(null);
    setHasRemoteStream(false);
    setRemoteStream(null);

    setRole('client');
    setRoomId(cleanRoom);
    webrtcManager.setRole('client');
    signalingService.joinRoom(cleanRoom, 'client', deviceName, pin);
    recordSession(cleanRoom, 'client', `Room ${cleanRoom}`);
    appendLog('info', 'Signaling', `Connecting to room ${cleanRoom}...`);
    setActiveSection('sessions');
  };

  const handleDisconnect = () => {
    webrtcManager.disconnect();
    signalingService.leaveRoom();
    setIsHosting(false);
    setHasRemoteStream(false);
    setLocalStream(null);
    setRemoteStream(null);
    setPeers([]);
    appendLog('info', 'Signaling', 'Disconnected from room.');
  };

  const currentDevice: SavedDevice = {
    id: deviceId,
    name: deviceName,
    os: env.os,
    browser: env.browser,
    deviceType: env.deviceType,
    lastRoomId: deviceId,
    lastSeen: Date.now(),
    online: signalingState === 'connected',
    isCurrent: true,
  };

  const handleAddSavedDevice = (name: string, targetRoomId: string) => {
    setSavedDevices((prev) => {
      const next: SavedDevice[] = [
        {
          id: 'dev_' + Math.random().toString(36).substring(2, 9),
          name,
          os: 'Remote Workstation',
          browser: 'WebRTC Peer',
          deviceType: 'desktop',
          lastRoomId: targetRoomId,
          lastSeen: Date.now(),
          online: false,
        },
        ...prev,
      ];
      localStorage.setItem(STORAGE_KEYS.SAVED_DEVICES, JSON.stringify(next));
      return next;
    });
    appendLog('info', 'System', `Saved device "${name}" (${targetRoomId}).`);
  };

  const handleRemoveSavedDevice = (id: string) => {
    setSavedDevices((prev) => {
      const next = prev.filter((d) => d.id !== id);
      localStorage.setItem(STORAGE_KEYS.SAVED_DEVICES, JSON.stringify(next));
      return next;
    });
  };

  const mergedRegisteredDevices = useMemo<RegisteredDevice[]>(() => {
    const map = new Map<string, RegisteredDevice>();
    for (const d of registeredDevices) {
      map.set(d.deviceId, { ...d, isCurrent: d.deviceId === deviceId });
    }
    for (const c of cloudDevices) {
      if (!map.has(c.deviceId)) {
        const ts = c.updatedAt?.toMillis?.() || Date.now();
        map.set(c.deviceId, {
          deviceId: c.deviceId,
          name: c.name,
          os: c.os,
          browser: c.browser,
          deviceType: c.deviceType,
          roomId: c.roomId || c.deviceId,
          hasPin: false,
          online: false,
          lastSeen: ts,
          registeredAt: c.createdAt?.toMillis?.() || ts,
          isCurrent: c.deviceId === deviceId,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      return b.lastSeen - a.lastSeen;
    });
  }, [cloudDevices, deviceId, registeredDevices]);

  const isPeerConnected = peers.length > 1 || hasRemoteStream;

  if (!authReady) {
    return (
      <div className="min-h-screen aero-bg text-slate-100 flex flex-col items-center justify-center gap-3">
        <AeroLogo className="w-12 h-12 animate-pulse drop-shadow-[0_0_16px_rgba(34,211,238,0.45)]" />
        <div className="text-sm font-semibold text-slate-300">Loading AeroDesk Pro...</div>
      </div>
    );
  }

  if (!authUser || !isAuthenticated) {
    return (
      <AuthDashboard
        pendingVerificationUser={authUser && !isAuthenticated ? authUser : null}
        onVerificationComplete={(verifiedUser) => {
          setAuthUser(verifiedUser);
          setVerifiedEmailFlag(Boolean(verifiedUser.emailVerified));
        }}
      />
    );
  }

  return (
    <div className="min-h-screen aero-bg text-slate-100 flex flex-col">
      <Header
        activeSection={activeSection}
        onNavigate={setActiveSection}
        signalingState={signalingState}
        deviceName={deviceName}
        deviceId={deviceId}
        isDeviceRegistered={isDeviceRegistered}
        userEmail={authUser.email}
        onSignOut={handleSignOut}
        onChangeDeviceName={handleChangeDeviceName}
        notifications={notifications}
        onClearNotifications={() => setNotifications([])}
        mobileSidebarOpen={mobileSidebarOpen}
        onToggleMobileSidebar={() => setMobileSidebarOpen((o) => !o)}
      />

      <div className="flex-1 flex max-w-[1600px] w-full mx-auto">
        <Sidebar
          activeSection={activeSection}
          onNavigate={setActiveSection}
          signalingState={signalingState}
          latencyMs={signalingLatencyMs}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <main className="flex-1 min-w-0 p-4 sm:p-6 overflow-x-hidden">
          {activeSection === 'dashboard' && (
            <DashboardHome
              config={config}
              onUpdateConfig={handleUpdateConfig}
              stats={stats}
              signalingState={signalingState}
              signalingLatencyMs={signalingLatencyMs}
              role={role}
              roomId={roomId}
              hostPin={hostPin}
              onChangeHostPin={setHostPin}
              captureSurface={captureSurface}
              onChangeCaptureSurface={setCaptureSurface}
              isHosting={isHosting}
              hasRemoteStream={hasRemoteStream}
              peers={peers}
              localStream={localStream}
              remoteStream={remoteStream}
              recentSessions={recentSessions}
              onStartHosting={handleStartHosting}
              onStopHosting={handleStopHosting}
              onQuickConnect={handleJoinRoom}
              onNavigate={setActiveSection}
              onClearHistory={() => {
                setRecentSessions([]);
                localStorage.removeItem(STORAGE_KEYS.RECENT_SESSIONS);
              }}
              connectionError={connectionError}
              displayMediaSupported={displayMediaSupported}
              deviceId={deviceId}
              isDeviceRegistered={isDeviceRegistered}
              registeredDevices={mergedRegisteredDevices}
              onGenerateNewDeviceId={() => handleGenerateNewDeviceId(true)}
            />
          )}

          {(activeSection === 'connect' || activeSection === 'host' || activeSection === 'sessions') && (
            <RemoteSessionView
              mode={activeSection}
              config={config}
              onUpdateConfig={handleUpdateConfig}
              stats={stats}
              role={role}
              roomId={roomId}
              hostPin={hostPin}
              onChangeHostPin={setHostPin}
              captureSurface={captureSurface}
              onChangeCaptureSurface={setCaptureSurface}
              isHosting={isHosting}
              hasRemoteStream={hasRemoteStream}
              isPeerConnected={isPeerConnected}
              peers={peers}
              localStream={localStream}
              remoteStream={remoteStream}
              remoteCursor={remoteCursor}
              lastRemoteInputLabel={lastRemoteInputLabel}
              connectionError={connectionError}
              displayMediaSupported={displayMediaSupported}
              onStartHosting={handleStartHosting}
              onStopHosting={handleStopHosting}
              onJoinRoom={handleJoinRoom}
              onDisconnect={handleDisconnect}
              onOpenSettings={() => setActiveSection('settings')}
            />
          )}

          {activeSection === 'devices' && (
            <DevicesPanel
              currentDevice={currentDevice}
              deviceId={deviceId}
              isDeviceRegistered={isDeviceRegistered}
              signalingState={signalingState}
              registrationError={registrationError}
              registeredDevices={mergedRegisteredDevices}
              onRegisterDevice={handleRegisterDevice}
              onUnregisterDevice={handleUnregisterDevice}
              onGenerateNewDeviceId={() => handleGenerateNewDeviceId(false)}
              onlinePeers={peers}
              savedDevices={savedDevices}
              onAddSavedDevice={handleAddSavedDevice}
              onRemoveSavedDevice={handleRemoveSavedDevice}
              onConnectToRoom={(targetRoom) => handleJoinRoom(targetRoom, '')}
            />
          )}

          {activeSection === 'files' && (
            <FileTransferPanel
              transfers={transfers}
              allowFileTransfer={config.allowFileTransfer}
              isPeerConnected={isPeerConnected}
              onLog={(lvl, msg) => appendLog(lvl, 'FileTransfer', msg)}
            />
          )}

          {activeSection === 'clipboard' && (
            <ClipboardPanel
              allowClipboard={config.allowClipboard}
              history={clipboardHistory}
              onAddHistory={(item) => setClipboardHistory((prev) => [item, ...prev].slice(0, 30))}
              onLog={(lvl, msg) => appendLog(lvl, 'Clipboard', msg)}
            />
          )}

          {activeSection === 'virtual-desktop' && (
            <VirtualDesktop
              role={role}
              isHosting={isHosting}
              hasRemoteStream={hasRemoteStream}
              localStream={localStream}
              remoteStream={remoteStream}
              stats={stats}
              captureSurface={captureSurface}
              displayMediaSupported={displayMediaSupported}
              onStartWindowShare={handleStartHosting}
            />
          )}

          {activeSection === 'diagnostics' && (
            <DiagnosticsPanel
              stats={stats}
              signalingState={signalingState}
              signalingLatencyMs={signalingLatencyMs}
              supportedCodecs={supportedCodecs}
            />
          )}

          {activeSection === 'logs' && (
            <LogsPanel logs={logs} onClearLogs={() => setLogs([])} />
          )}

          {activeSection === 'settings' && (
            <SettingsPanel
              config={config}
              onUpdateConfig={handleUpdateConfig}
              supportedCodecs={supportedCodecs}
            />
          )}
        </main>
      </div>

      <FooterBar />
      <OfflineIndicator />
    </div>
  );
}
