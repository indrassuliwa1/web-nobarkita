import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getDatabase,
  get,
  onDisconnect,
  onValue,
  push,
  ref,
  remove,
  set,
  type Database,
  type Unsubscribe,
} from 'firebase/database';
import { getAuth, type Auth } from 'firebase/auth';
import type {
  ChatMessage,
  DonationSettings,
  Presence,
  RoomEffect,
  RoomMeta,
  VideoState,
} from './types';
import { generateRoomCode } from './utils';

const env = import.meta.env;

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: env.VITE_FIREBASE_DATABASE_URL,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.databaseURL,
);

let app: FirebaseApp | null = null;
let database: Database | null = null;
let auth: Auth | null = null;

if (isFirebaseConfigured) {
  try {
    app = initializeApp(firebaseConfig);
    database = getDatabase(app);
    auth = getAuth(app);
  } catch (error) {
    console.error('[Firebase] Gagal inisialisasi:', error);
  }
}

/** Auth dipakai hanya oleh halaman /admin. */
export function getAdminAuth(): Auth {
  if (!auth) throw new Error('Firebase Auth belum tersedia. Periksa konfigurasi .env.');
  return auth;
}

function db(): Database {
  if (!database) {
    throw new Error('Firebase belum dikonfigurasi. Isi file .env terlebih dahulu.');
  }
  return database;
}

function roomPath(roomId: string, ...segments: string[]): string {
  return ['rooms', roomId, ...segments].join('/');
}

/* -------------------------------------------------------------------------- */
/*                                   Room                                     */
/* -------------------------------------------------------------------------- */

/**
 * Membuat room dengan kode unik 6 karakter. Jika kode sudah dipakai,
 * percobaan diulang beberapa kali.
 */
export async function createRoom(hostName: string, hostId: string): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = generateRoomCode();
    const metaRef = ref(db(), roomPath(code, 'meta'));

    if ((await get(metaRef)).exists()) continue;

    const meta: RoomMeta = {
      createdAt: Date.now(),
      hostName,
      hostId,
      videoUrl: null,
    };
    await set(metaRef, meta);
    return code;
  }

  throw new Error('Gagal membuat kode room unik. Coba lagi sebentar.');
}

export async function roomExists(roomId: string): Promise<boolean> {
  const snapshot = await get(ref(db(), roomPath(roomId, 'meta')));
  return snapshot.exists();
}

export async function getRoomMeta(roomId: string): Promise<RoomMeta | null> {
  const snapshot = await get(ref(db(), roomPath(roomId, 'meta')));
  return (snapshot.val() as RoomMeta | null) ?? null;
}

export function subscribeRoomMeta(
  roomId: string,
  callback: (meta: RoomMeta | null) => void,
): Unsubscribe {
  return onValue(ref(db(), roomPath(roomId, 'meta')), (snapshot) => {
    callback((snapshot.val() as RoomMeta | null) ?? null);
  });
}

export async function updateVideoUrl(roomId: string, videoUrl: string | null): Promise<void> {
  await set(ref(db(), roomPath(roomId, 'meta', 'videoUrl')), videoUrl);
}

/* -------------------------------------------------------------------------- */
/*                                Video sync                                  */
/* -------------------------------------------------------------------------- */

export function subscribeVideoState(
  roomId: string,
  callback: (state: VideoState | null) => void,
): Unsubscribe {
  return onValue(ref(db(), roomPath(roomId, 'videoState')), (snapshot) => {
    callback((snapshot.val() as VideoState | null) ?? null);
  });
}

export async function publishVideoState(roomId: string, state: VideoState): Promise<void> {
  await set(ref(db(), roomPath(roomId, 'videoState')), state);
}

/* -------------------------------------------------------------------------- */
/*                                   Chat                                     */
/* -------------------------------------------------------------------------- */

export function subscribeMessages(
  roomId: string,
  callback: (messages: ChatMessage[]) => void,
): Unsubscribe {
  return onValue(ref(db(), roomPath(roomId, 'messages')), (snapshot) => {
    const raw = snapshot.val() as Record<string, ChatMessage> | null;
    const messages = raw ? Object.values(raw) : [];
    callback(messages.sort((a, b) => a.timestamp - b.timestamp));
  });
}

export async function sendMessage(
  roomId: string,
  sender: string,
  text: string,
  type: ChatMessage['type'] = 'user',
): Promise<void> {
  const listRef = ref(db(), roomPath(roomId, 'messages'));
  const messageRef = push(listRef);
  const message: ChatMessage = {
    id: messageRef.key ?? crypto.randomUUID(),
    sender,
    text,
    type,
    timestamp: Date.now(),
  };
  await set(messageRef, message);
}

/* -------------------------------------------------------------------------- */
/*                              WebRTC signaling                              */
/* -------------------------------------------------------------------------- */

export interface SessionDescriptionPayload {
  type: 'offer' | 'answer';
  sdp: string;
  from: string;
  /** Unik per RTCPeerConnection; dipakai untuk membuang sinyal sesi lama. */
  sessionId: string;
  createdAt: number;
}

export interface IceCandidatePayload {
  candidate: string;
  sdpMid: string | null;
  sdpMLineIndex: number | null;
  usernameFragment: string | null;
  from: string;
  role: 'host' | 'viewer';
  sessionId: string;
  createdAt: number;
}

export interface ViewerSignal {
  userId: string;
  name: string;
  joinedAt: number;
}

/* -------------------------------------------------------------------------- */
/*                              WebRTC signaling                              */
/* -------------------------------------------------------------------------- */

function webrtcPath(roomId: string, ...segments: string[]): string {
  return roomPath(roomId, 'webrtc', ...segments);
}

export async function announceViewer(
  roomId: string,
  userId: string,
  name: string,
): Promise<void> {
  const signal: ViewerSignal = { userId, name, joinedAt: Date.now() };
  await set(ref(db(), webrtcPath(roomId, 'viewer')), signal);
}

export async function removeViewer(roomId: string, viewerId: string): Promise<void> {
  const snapshot = await get(ref(db(), webrtcPath(roomId, 'viewer')));
  const viewer = snapshot.val() as ViewerSignal | null;
  if (viewer?.userId === viewerId) {
    await remove(ref(db(), webrtcPath(roomId, 'viewer')));
  }
}

export function subscribeViewer(
  roomId: string,
  callback: (viewer: ViewerSignal | null) => void,
): Unsubscribe {
  return onValue(ref(db(), webrtcPath(roomId, 'viewer')), (snapshot) => {
    callback((snapshot.val() as ViewerSignal | null) ?? null);
  });
}

export async function publishOffer(
  roomId: string,
  sdp: string,
  from: string,
  sessionId: string,
): Promise<void> {
  const payload: SessionDescriptionPayload = {
    type: 'offer',
    sdp,
    from,
    sessionId,
    createdAt: Date.now(),
  };
  await set(ref(db(), webrtcPath(roomId, 'offer')), payload);
}

export async function publishAnswer(
  roomId: string,
  sdp: string,
  from: string,
  sessionId: string,
): Promise<void> {
  const payload: SessionDescriptionPayload = {
    type: 'answer',
    sdp,
    from,
    sessionId,
    createdAt: Date.now(),
  };
  await set(ref(db(), webrtcPath(roomId, 'answer')), payload);
}

export function subscribeOffer(
  roomId: string,
  callback: (offer: SessionDescriptionPayload | null) => void,
): Unsubscribe {
  return onValue(ref(db(), webrtcPath(roomId, 'offer')), (snapshot) => {
    callback((snapshot.val() as SessionDescriptionPayload | null) ?? null);
  });
}

export function subscribeAnswer(
  roomId: string,
  callback: (answer: SessionDescriptionPayload | null) => void,
): Unsubscribe {
  return onValue(ref(db(), webrtcPath(roomId, 'answer')), (snapshot) => {
    callback((snapshot.val() as SessionDescriptionPayload | null) ?? null);
  });
}

export async function pushIceCandidate(
  roomId: string,
  role: 'host' | 'viewer',
  candidate: Omit<IceCandidatePayload, 'from' | 'role' | 'sessionId' | 'createdAt'>,
  from: string,
  sessionId: string,
): Promise<void> {
  const pool = role === 'host' ? 'hostCandidates' : 'viewerCandidates';
  const payload: IceCandidatePayload = {
    ...candidate,
    from,
    role,
    sessionId,
    createdAt: Date.now(),
  };
  await set(push(ref(db(), webrtcPath(roomId, pool))), payload);
}

export function subscribeIceCandidates(
  roomId: string,
  role: 'host' | 'viewer',
  callback: (candidates: Record<string, IceCandidatePayload>) => void,
): Unsubscribe {
  const pool = role === 'host' ? 'hostCandidates' : 'viewerCandidates';
  return onValue(ref(db(), webrtcPath(roomId, pool)), (snapshot) => {
    callback((snapshot.val() as Record<string, IceCandidatePayload> | null) ?? {});
  });
}

/** Hapus offer/answer/candidate lama sebelum sesi WebRTC baru dimulai. */
export async function clearPeerSignaling(roomId: string): Promise<void> {
  const base = webrtcPath(roomId);
  await Promise.all([
    remove(ref(db(), `${base}/offer`)),
    remove(ref(db(), `${base}/answer`)),
    remove(ref(db(), `${base}/hostCandidates`)),
    remove(ref(db(), `${base}/viewerCandidates`)),
  ]);
}

/** Dipakai host saat keluar room. */
export async function clearWebRtc(roomId: string): Promise<void> {
  await remove(ref(db(), webrtcPath(roomId)));
}

/* -------------------------------------------------------------------------- */
/*                            Oncam (video call)                               */
/* -------------------------------------------------------------------------- */

/**
 * Signaling video call 1-on-1. Sengaja dipisah dari `webrtc/` yang dipakai
 * untuk streaming film agar kedua sesi tidak saling menimpa.
 */
export type OncamPeer = 'caller' | 'callee';

export interface OncamDescriptionPayload {
  type: 'offer' | 'answer';
  sdp: string;
  /** userId pengirim */
  from: string;
  /** Unik per RTCPeerConnection, dipakai untuk membuang sinyal sesi lama. */
  sessionId: string;
  createdAt: number;
}

export interface OncamCandidatePayload {
  candidate: string;
  sdpMid: string | null;
  sdpMLineIndex: number | null;
  usernameFragment: string | null;
  from: string;
  sessionId: string;
  createdAt: number;
}

export interface OncamParticipant {
  userId: string;
  name: string;
  joinedAt: number;
  micMuted?: boolean;
}

function oncamPath(roomId: string, ...segments: string[]): string {
  return roomPath(roomId, 'oncam', ...segments);
}

export async function getOncamOffer(roomId: string): Promise<OncamDescriptionPayload | null> {
  const snapshot = await get(ref(db(), oncamPath(roomId, 'offer')));
  return (snapshot.val() as OncamDescriptionPayload | null) ?? null;
}

export async function publishOncamDescription(
  roomId: string,
  payload: OncamDescriptionPayload,
): Promise<void> {
  await set(ref(db(), oncamPath(roomId, payload.type)), payload);
}

export function subscribeOncamDescription(
  roomId: string,
  type: 'offer' | 'answer',
  callback: (payload: OncamDescriptionPayload | null) => void,
): Unsubscribe {
  return onValue(ref(db(), oncamPath(roomId, type)), (snapshot) => {
    callback((snapshot.val() as OncamDescriptionPayload | null) ?? null);
  });
}

export function subscribeOncamParticipants(
  roomId: string,
  callback: (participants: Record<string, OncamParticipant>) => void,
): Unsubscribe {
  return onValue(ref(db(), oncamPath(roomId, 'participants')), (snapshot) => {
    callback((snapshot.val() as Record<string, OncamParticipant> | null) ?? {});
  });
}

export async function setOncamParticipant(
  roomId: string,
  participant: OncamParticipant,
): Promise<void> {
  await set(ref(db(), oncamPath(roomId, 'participants', participant.userId)), participant);
}

export async function removeOncamParticipant(roomId: string, userId: string): Promise<void> {
  await remove(ref(db(), oncamPath(roomId, 'participants', userId)));
}

export async function pushOncamCandidate(
  roomId: string,
  peer: OncamPeer,
  payload: Omit<OncamCandidatePayload, 'from' | 'sessionId' | 'createdAt'>,
  from: string,
  sessionId: string,
): Promise<void> {
  const pool = peer === 'caller' ? 'callerCandidates' : 'calleeCandidates';
  const full: OncamCandidatePayload = {
    ...payload,
    from,
    sessionId,
    createdAt: Date.now(),
  };
  await set(push(ref(db(), oncamPath(roomId, pool))), full);
}

export function subscribeOncamCandidates(
  roomId: string,
  peer: OncamPeer,
  callback: (candidates: Record<string, OncamCandidatePayload>) => void,
): Unsubscribe {
  const pool = peer === 'caller' ? 'callerCandidates' : 'calleeCandidates';
  return onValue(ref(db(), oncamPath(roomId, pool)), (snapshot) => {
    callback((snapshot.val() as Record<string, OncamCandidatePayload> | null) ?? {});
  });
}

/** Hapus seluruh dokumen signaling oncam saat panggilan berakhir. */
export async function clearOncamSignaling(roomId: string): Promise<void> {
  await remove(ref(db(), oncamPath(roomId)));
}

/* -------------------------------------------------------------------------- */
/*                            Live effects / prank                            */
/* -------------------------------------------------------------------------- */

function effectsPath(roomId: string): string {
  return roomPath(roomId, 'effects');
}

/** Event reaksi/prank disimpan sementara; dihapus setelah diputar. */
export async function publishEffect(roomId: string, effect: RoomEffect): Promise<void> {
  await set(ref(db(), `${effectsPath(roomId)}/${effect.id}`), effect);
}

export function subscribeEffects(
  roomId: string,
  callback: (effects: Record<string, RoomEffect>) => void,
): Unsubscribe {
  return onValue(ref(db(), effectsPath(roomId)), (snapshot) => {
    callback((snapshot.val() as Record<string, RoomEffect> | null) ?? {});
  });
}

export async function removeEffect(roomId: string, effectId: string): Promise<void> {
  await remove(ref(db(), `${effectsPath(roomId)}/${effectId}`));
}

/** Bersihkan seluruh event efek saat room berakhir. */
export async function clearEffects(roomId: string): Promise<void> {
  await remove(ref(db(), effectsPath(roomId)));
}

/* -------------------------------------------------------------------------- */
/*                       Donation / QR DANA settings                          */
/* -------------------------------------------------------------------------- */

export function subscribeDonation(
  callback: (settings: DonationSettings | null) => void,
): Unsubscribe {
  return onValue(ref(db(), 'settings/donation'), (snapshot) => {
    callback((snapshot.val() as DonationSettings | null) ?? null);
  });
}

export async function saveDonation(settings: DonationSettings): Promise<void> {
  await set(ref(db(), 'settings/donation'), settings);
}

/* -------------------------------------------------------------------------- */
/*                                 Presence                                   */
/* -------------------------------------------------------------------------- */

export function subscribePresence(
  roomId: string,
  callback: (presence: Record<string, Presence>) => void,
): Unsubscribe {
  return onValue(ref(db(), roomPath(roomId, 'presence')), (snapshot) => {
    callback((snapshot.val() as Record<string, Presence> | null) ?? {});
  });
}

/**
 * Menandai pengguna online dan mendaftarkan onDisconnect agar status
 * otomatis berubah saat tab ditutup / koneksi putus.
 * Mengembalikan fungsi cleanup untuk keluar dari room.
 */
export async function attachPresence(
  roomId: string,
  userId: string,
  name: string,
): Promise<() => Promise<void>> {
  const presenceRef = ref(db(), roomPath(roomId, 'presence', userId));
  const connectedRef = ref(db(), '.info/connected');

  const stopWatching = onValue(connectedRef, (snapshot) => {
    if (snapshot.val() !== true) return;

    void onDisconnect(presenceRef)
      .set({ name, online: false, lastSeen: Date.now() } satisfies Presence)
      .catch((error: unknown) => console.error('[Presence] onDisconnect gagal:', error));

    void set(presenceRef, { name, online: true, lastSeen: Date.now() } satisfies Presence);
  });

  return async () => {
    stopWatching();
    try {
      await remove(presenceRef);
    } catch (error) {
      console.error('[Presence] Gagal menghapus presence:', error);
    }
  };
}
