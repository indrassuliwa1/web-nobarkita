/**
 * Konfigurasi bersama untuk koneksi WebRTC (streaming nobar & video call).
 *
 * STUN publik Google dipakai untuk penemuan alamat publik. Jika env TURN
 * tersedia, server tersebut ditambahkan sebagai fallback untuk jaringan
 * dengan NAT ketat / symmetric NAT / CGNAT (termasuk data seluler).
 */
import { debugLog } from './utils';

const env = import.meta.env;

function optionalEnv(key: string): string | undefined {
  const value = env[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

let turnConfigLogged = false;

export function isTurnConfigured(): boolean {
  const username = optionalEnv('VITE_TURN_USERNAME');
  const credential = optionalEnv('VITE_TURN_CREDENTIAL');
  return Boolean(username && credential);
}

export function logWebRtcConfigOnce(): void {
  if (turnConfigLogged) return;
  turnConfigLogged = true;
  debugLog(`[WebRTC] TURN configured: ${isTurnConfigured()}`);
}

function getStunIceServers(): RTCIceServer[] {
  return [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.relay.metered.ca:80' },
  ];
}

/** Stream film (host-viewer): STUN saja agar file video besar tidak lewat relay TURN. */
export function createFilmRtcConfiguration(): RTCConfiguration {
  return {
    iceServers: getStunIceServers(),
    iceCandidatePoolSize: 10,
    bundlePolicy: 'balanced',
    rtcpMuxPolicy: 'require',
  };
}

/** Video call (kamera+mic): boleh pakai TURN untuk NAT ketat/data seluler. */
export function createOncamRtcConfiguration(): RTCConfiguration {
  const turnUrl = optionalEnv('VITE_TURN_URL');
  const turnUrlTls = optionalEnv('VITE_TURN_URL_TLS');
  const username = optionalEnv('VITE_TURN_USERNAME');
  const credential = optionalEnv('VITE_TURN_CREDENTIAL');

  const iceServers: RTCIceServer[] = getStunIceServers();

  if (username && credential) {
    iceServers.push({
      urls: turnUrl || 'turn:global.relay.metered.ca:80',
      username,
      credential,
    });
    iceServers.push({
      urls: 'turn:global.relay.metered.ca:80?transport=tcp',
      username,
      credential,
    });
    iceServers.push({
      urls: 'turn:global.relay.metered.ca:443',
      username,
      credential,
    });
    iceServers.push({
      urls: turnUrlTls || 'turns:global.relay.metered.ca:443?transport=tcp',
      username,
      credential,
    });
  }

  return {
    iceServers,
    iceCandidatePoolSize: 10,
    bundlePolicy: 'balanced',
    rtcpMuxPolicy: 'require',
  };
}

/** Resolusi & frame rate hemat bandwidth/kuota TURN (tampilan PiP/kotak kecil). */
export const ONCAM_VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  width: { ideal: 420, max: 480 },
  height: { ideal: 315, max: 360 },
  frameRate: { ideal: 18, max: 20 },
};

/** Audio jernih tapi hemat bandwidth. */
export const ONCAM_AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

export function getOncamConstraints(): MediaStreamConstraints {
  return {
    video: ONCAM_VIDEO_CONSTRAINTS,
    audio: ONCAM_AUDIO_CONSTRAINTS,
  };
}
