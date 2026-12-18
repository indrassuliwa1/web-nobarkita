/**
 * Konfigurasi WebRTC untuk streaming film (host → viewer).
 *
 * Video call (kamera & mikrofon) sudah ditangani LiveKit Cloud di `src/oncam.ts`,
 * jadi STUN/TURN manual tidak lagi dipakai untuk VC.
 */

function getStunIceServers(): RTCIceServer[] {
  return [{ urls: 'stun:stun.l.google.com:19302' }];
}

/** Stream film (host-viewer): STUN saja agar file video besar tidak lewat relay TURN. */
export function createRtcConfiguration(): RTCConfiguration {
  return {
    iceServers: getStunIceServers(),
    iceCandidatePoolSize: 10,
    bundlePolicy: 'balanced',
    rtcpMuxPolicy: 'require',
  };
}
