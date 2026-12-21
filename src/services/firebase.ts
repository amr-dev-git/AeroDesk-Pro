import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

// Blueprint validation constants (mirrored verbatim from firebase-blueprint.json)
export const DEVICE_ID_REGEX = /^[A-Z0-9_-]{3,32}$/;
export const MAX_DISPLAY_NAME_LEN = 64;
export const MAX_DEVICE_NAME_LEN = 48;
export const MAX_OS_LEN = 64;
export const MAX_BROWSER_LEN = 48;

export interface CloudUserProfile {
  uid: string;
  displayName: string;
  email: string;
  defaultDeviceId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CloudUserDevice {
  deviceId: string;
  ownerId: string;
  name: string;
  os: string;
  browser: string;
  deviceType: 'desktop' | 'mobile';
  roomId: string;
  createdAt?: { toMillis?: () => number };
  updatedAt?: { toMillis?: () => number };
}

function sanitizeBound(value: string, maxLen: number, fallback: string): string {
  const cleaned = value.trim().slice(0, maxLen);
  return cleaned || fallback;
}

function normalizeDeviceId(id: string): string {
  const upper = id.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  if (DEVICE_ID_REGEX.test(upper)) return upper;
  return `PC-${Math.floor(10000 + Math.random() * 90000)}`;
}

export async function ensureUserProfile(
  user: User,
  fallbackDisplayName: string,
  defaultDeviceId: string
): Promise<CloudUserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as CloudUserProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const email = (user.email || '').trim();
  const displayName = sanitizeBound(
    user.displayName || fallbackDisplayName || email.split('@')[0] || 'AeroDesk User',
    MAX_DISPLAY_NAME_LEN,
    'AeroDesk User'
  );
  const safeDeviceId = normalizeDeviceId(defaultDeviceId);

  const profileData = {
    uid: user.uid,
    displayName,
    email,
    defaultDeviceId: safeDeviceId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, profileData);
    return {
      uid: user.uid,
      displayName,
      email,
      defaultDeviceId: safeDeviceId,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserProfileFields(
  uid: string,
  updates: { displayName?: string; defaultDeviceId?: string }
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.displayName === 'string') {
    payload.displayName = sanitizeBound(updates.displayName, MAX_DISPLAY_NAME_LEN, 'AeroDesk User');
  }
  if (typeof updates.defaultDeviceId === 'string') {
    payload.defaultDeviceId = normalizeDeviceId(updates.defaultDeviceId);
  }
  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadUserDevices(uid: string): Promise<CloudUserDevice[]> {
  const path = `users/${uid}/devices`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CloudUserDevice);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserDevice(
  uid: string,
  device: {
    deviceId: string;
    name: string;
    os: string;
    browser: string;
    deviceType: 'desktop' | 'mobile';
    roomId: string;
  }
): Promise<void> {
  const safeDeviceId = normalizeDeviceId(device.deviceId);
  const safeRoomId = normalizeDeviceId(device.roomId || safeDeviceId);
  const path = `users/${uid}/devices/${safeDeviceId}`;
  const ref = doc(db, 'users', uid, 'devices', safeDeviceId);

  const safeName = sanitizeBound(device.name, MAX_DEVICE_NAME_LEN, 'Workstation');
  const safeOs = sanitizeBound(device.os, MAX_OS_LEN, 'Unknown OS');
  const safeBrowser = sanitizeBound(device.browser, MAX_BROWSER_LEN, 'Web Browser');
  const safeType = device.deviceType === 'mobile' ? 'mobile' : 'desktop';

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        name: safeName,
        os: safeOs,
        browser: safeBrowser,
        deviceType: safeType,
        roomId: safeRoomId,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        deviceId: safeDeviceId,
        ownerId: uid,
        name: safeName,
        os: safeOs,
        browser: safeBrowser,
        deviceType: safeType,
        roomId: safeRoomId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserDevice(uid: string, deviceId: string): Promise<void> {
  const safeDeviceId = deviceId.trim().toUpperCase();
  if (!DEVICE_ID_REGEX.test(safeDeviceId)) return;
  const path = `users/${uid}/devices/${safeDeviceId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'devices', safeDeviceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
