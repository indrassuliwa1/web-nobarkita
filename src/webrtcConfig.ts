/**
 * Konfigurasi bersama untuk koneksi WebRTC (streaming nobar & video call).
 *
 * STUN publik Google dipakai untuk penemuan alamat publik. Jika env TURN
 * tersedia, server tersebut ditambahkan sebagai fallback untuk jaringan
 * dengan NAT ketat / symmetric NAT / CGNAT (termasuk data seluler).
 */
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
  console.log(`[WebRTC] TURN configured: ${isTurnConfigured()}`);
}

export function createRtcConfiguration(): RTCConfiguration {
  const turnUrl = optionalEnv('VITE_TURN_URL');
  const turnUrlTls = optionalEnv('VITE_TURN_URL_TLS');
  const username = optionalEnv('VITE_TURN_USERNAME');
  const credential = optionalEnv('VITE_TURN_CREDENTIAL');

  const iceServers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.relay.metered.ca:80' },
  ];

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

/** Resolusi & frame rate hemat bandwidth agar tidak mengganggu streaming nobar. */
export const ONCAM_VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  width: { ideal: 640, max: 854 },
  height: { ideal: 360, max: 480 },
  frameRate: { ideal: 20, max: 24 },
};

/** Echo cancellation dll. agar suara film dari speaker tidak mantul ke mic. */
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
