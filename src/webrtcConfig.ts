/**
 * Konfigurasi bersama untuk koneksi WebRTC (streaming nobar & video call).
 *
 * STUN publik Google dipakai untuk penemuan alamat publik. Jika env TURN
 * tersedia, server tersebut ditambahkan sebagai fallback untuk jaringan
 * dengan NAT ketat / symmetric NAT.
 */
const env = import.meta.env;

function optionalEnv(key: string): string | undefined {
  const value = env[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

export function createRtcConfiguration(): RTCConfiguration {
  const iceServers: RTCIceServer[] = [
    {
      urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'],
    },
  ];

  // Opsional: isi variabel berikut di .env jika memakai TURN server sendiri.
  // Contoh: VITE_TURN_URL=turn:turn.example.com:3478?transport=udp
  const turnUrl = optionalEnv('VITE_TURN_URL');
  if (turnUrl) {
    iceServers.push({
      urls: turnUrl,
      username: optionalEnv('VITE_TURN_USERNAME') ?? '',
      credential: optionalEnv('VITE_TURN_CREDENTIAL') ?? '',
    });
  }

  return {
    iceServers,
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
