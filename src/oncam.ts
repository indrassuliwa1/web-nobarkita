import {
  ConnectionState,
  Room,
  RoomEvent,
  Track,
  type AudioCaptureOptions,
  type RemoteAudioTrack,
  type RemoteVideoTrack,
  type VideoCaptureOptions,
} from 'livekit-client';

/* -------------------------------------------------------------------------- */
/*                                   Types                                    */
/* -------------------------------------------------------------------------- */

export type OncamStatus =
  | 'idle'
  | 'requesting'
  | 'waiting'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'failed';

export interface OncamHandlers {
  onStatus?: (status: OncamStatus, detail?: string) => void;
  onError?: (message: string) => void;
  /** Stream lokal (kamera + mic) untuk preview dan indikator MIC. */
  onLocalStream?: (stream: MediaStream) => void;
  onRemoteVideoTrack?: (track: RemoteVideoTrack) => void;
  onRemoteAudioTrack?: (track: RemoteAudioTrack) => void;
  onRemoteTrackCleared?: (kind: 'video' | 'audio') => void;
  /** Track layar host (film) — sumbernya Track.Source.ScreenShare. */
  onRemoteScreenVideoTrack?: (track: RemoteVideoTrack) => void;
  onRemoteScreenAudioTrack?: (track: RemoteAudioTrack) => void;
  onRemoteScreenTrackCleared?: (kind: 'video' | 'audio') => void;
  onRemoteName?: (name: string) => void;
}

export interface OncamSession {
  start: () => Promise<void>;
  toggleMic: () => Promise<boolean>;
  toggleCamera: () => Promise<boolean>;
  replaceMic: (deviceId: string) => Promise<string | null>;
  /** Terbitkan stream layar host (film captureStream) ke room yang sama. */
  publishScreenStream: (stream: MediaStream) => Promise<void>;
  unpublishScreenStream: () => Promise<void>;
  hangup: () => Promise<void>;
  isActive: () => boolean;
  isMicEnabled: () => boolean;
}

/* -------------------------------------------------------------------------- */
/*                            Capture & error config                          */
/* -------------------------------------------------------------------------- */

/** Resolusi hemat bandwidth untuk kotak PiP video call. */
const VIDEO_CAPTURE_OPTIONS: VideoCaptureOptions = {
  resolution: { width: 420, height: 315, frameRate: 18 },
};

const AUDIO_CAPTURE_OPTIONS: AudioCaptureOptions = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

function describeMediaError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  const message = error instanceof Error ? error.message : String(error);

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'Izin kamera/mikrofon ditolak. Izinkan akses di browser, lalu coba lagi.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return 'Kamera atau mikrofon tidak ditemukan / tidak mendukung pengaturan ini.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.';
  }
  return `Gagal mengakses kamera/mikrofon: ${message}`;
}

/* -------------------------------------------------------------------------- */
/*                                 Controller                                 */
/* -------------------------------------------------------------------------- */

/**
 * Controller video call 1-on-1 berbasis LiveKit Cloud.
 * Signaling, ICE, dan relay sepenuhnya ditangani LiveKit (tidak ada TURN manual).
 */
export function createOncamSession(
  roomId: string,
  name: string,
  handlers: OncamHandlers,
): OncamSession {
  const room = new Room({
    adaptiveStream: true,
    dynacast: true,
    videoCaptureDefaults: VIDEO_CAPTURE_OPTIONS,
    audioCaptureDefaults: AUDIO_CAPTURE_OPTIONS,
  });

  let status: OncamStatus = 'idle';
  let started = false;
  let destroyed = false;
  let eventsBound = false;
  let micEnabled = true;
  let cameraEnabled = true;
  /** Stream film host yang menunggu room terhubung sebelum diterbitkan. */
  let pendingScreenStream: MediaStream | null = null;

  function setStatus(next: OncamStatus, detail?: string): void {
    if (status === next && !detail) return;
    status = next;
    handlers.onStatus?.(next, detail);
  }

  /* ------------------------------- Token API ------------------------------- */

  async function fetchToken(): Promise<{ token: string; url: string }> {
    const params = new URLSearchParams({ room: roomId, name });
    const response = await fetch(`/api/livekit-token?${params.toString()}`, {
      headers: { Accept: 'application/json' },
    });

    const payload = (await response.json().catch(() => null)) as
      | { token?: unknown; url?: unknown; error?: unknown }
      | null;

    if (!response.ok) {
      const detail = typeof payload?.error === 'string' ? payload.error : `HTTP ${response.status}`;
      throw new Error(`Gagal mengambil token video call: ${detail}`);
    }

    if (typeof payload?.token !== 'string' || typeof payload?.url !== 'string') {
      throw new Error(
        'Endpoint /api/livekit-token tidak tersedia. Jalankan lewat Vercel (atau `vercel dev`) agar video call berfungsi.',
      );
    }

    return { token: payload.token, url: payload.url };
  }

  /* ----------------------------- Local media ------------------------------ */

  function publishLocalStream(): void {
    const tracks: MediaStreamTrack[] = [];
    for (const source of [Track.Source.Camera, Track.Source.Microphone]) {
      const mediaTrack = room.localParticipant.getTrackPublication(source)?.track?.mediaStreamTrack;
      if (mediaTrack) tracks.push(mediaTrack);
    }
    if (tracks.length > 0) {
      handlers.onLocalStream?.(new MediaStream(tracks));
    }
  }

  /* ------------------------------- Remote media --------------------------- */

  function clearRemoteTracks(): void {
    for (const participant of room.remoteParticipants.values()) {
      for (const publication of participant.trackPublications.values()) {
        publication.track?.detach();
      }
    }
    handlers.onRemoteTrackCleared?.('video');
    handlers.onRemoteTrackCleared?.('audio');
    handlers.onRemoteScreenTrackCleared?.('video');
    handlers.onRemoteScreenTrackCleared?.('audio');
  }

  function syncStatusWithParticipants(): void {
    if (destroyed) return;
    if (room.remoteParticipants.size > 0) {
      setStatus('connected');
    } else {
      setStatus('waiting', 'Menunggu lawan bicara bergabung…');
    }
  }

  /* -------------------------------- Events -------------------------------- */

  function bindRoomEvents(): void {
    if (eventsBound) return;
    eventsBound = true;

    room
      .on(RoomEvent.Connected, () => {
        syncStatusWithParticipants();
      })
      .on(RoomEvent.Reconnecting, () => {
        setStatus('reconnecting');
      })
      .on(RoomEvent.Reconnected, () => {
        syncStatusWithParticipants();
      })
      .on(RoomEvent.Disconnected, () => {
        clearRemoteTracks();
        if (destroyed) return;
        // Putus tak terduga: izinkan "Mulai VC" membuat sesi baru.
        started = false;
        setStatus('idle', 'Video call terputus.');
      })
      .on(RoomEvent.ParticipantConnected, (participant) => {
        if (participant.name) handlers.onRemoteName?.(participant.name);
        syncStatusWithParticipants();
      })
      .on(RoomEvent.ParticipantDisconnected, () => {
        clearRemoteTracks();
        if (room.remoteParticipants.size > 0) {
          setStatus('connected');
        } else {
          setStatus('waiting', 'Lawan bicara keluar dari panggilan.');
        }
      })
      .on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
        if (participant.name) handlers.onRemoteName?.(participant.name);
        const isScreen = publication.source === Track.Source.ScreenShare;
        if (track.kind === Track.Kind.Video) {
          if (isScreen) {
            handlers.onRemoteScreenVideoTrack?.(track as RemoteVideoTrack);
          } else {
            handlers.onRemoteVideoTrack?.(track as RemoteVideoTrack);
          }
        } else if (track.kind === Track.Kind.Audio) {
          if (isScreen) {
            handlers.onRemoteScreenAudioTrack?.(track as RemoteAudioTrack);
          } else {
            handlers.onRemoteAudioTrack?.(track as RemoteAudioTrack);
          }
        }
      })
      .on(RoomEvent.TrackUnsubscribed, (track, publication) => {
        track.detach();
        if (publication.source === Track.Source.ScreenShare) {
          handlers.onRemoteScreenTrackCleared?.(track.kind === Track.Kind.Video ? 'video' : 'audio');
        } else {
          handlers.onRemoteTrackCleared?.(track.kind === Track.Kind.Video ? 'video' : 'audio');
        }
      })
      .on(RoomEvent.LocalTrackPublished, () => {
        publishLocalStream();
      });
  }

  /* --------------------------------- Public -------------------------------- */

  async function start(): Promise<void> {
    if (started || destroyed) return;
    started = true;
    setStatus('requesting');

    if (!navigator.mediaDevices?.getUserMedia) {
      started = false;
      setStatus('failed');
      handlers.onError?.('Browser tidak mendukung akses kamera/mikrofon (atau bukan HTTPS).');
      return;
    }

    let connection: { token: string; url: string };
    try {
      connection = await fetchToken();
    } catch (error) {
      started = false;
      setStatus('failed', 'Token video call tidak tersedia.');
      handlers.onError?.(error instanceof Error ? error.message : 'Gagal mengambil token video call.');
      return;
    }

    if (destroyed) return;
    bindRoomEvents();

    try {
      await room.connect(connection.url, connection.token, { autoSubscribe: true });
    } catch (error) {
      console.error('[Oncam] Gagal connect ke LiveKit:', error);
      started = false;
      setStatus('failed', 'Gagal terhubung ke server video call.');
      handlers.onError?.('Gagal terhubung ke video call. Periksa koneksi lalu coba lagi.');
      return;
    }

    if (destroyed) {
      await room.disconnect().catch(() => undefined);
      return;
    }

    try {
      await room.localParticipant.setMicrophoneEnabled(true);
      micEnabled = true;
      await room.localParticipant.setCameraEnabled(true);
      cameraEnabled = true;
      publishLocalStream();
      if (pendingScreenStream) {
        const pending = pendingScreenStream;
        pendingScreenStream = null;
        await publishScreenStream(pending);
      }
    } catch (error) {
      setStatus('failed');
      handlers.onError?.(describeMediaError(error));
      return;
    }

    syncStatusWithParticipants();
  }

  async function toggleMic(): Promise<boolean> {
    const next = !micEnabled;
    try {
      await room.localParticipant.setMicrophoneEnabled(next);
      micEnabled = next;
      console.log('[VC Audio] toggleMic', { micEnabled });
    } catch (error) {
      handlers.onError?.(describeMediaError(error));
    }
    publishLocalStream();
    return micEnabled;
  }

  async function toggleCamera(): Promise<boolean> {
    const next = !cameraEnabled;
    try {
      await room.localParticipant.setCameraEnabled(next);
      cameraEnabled = next;
    } catch (error) {
      handlers.onError?.(describeMediaError(error));
    }
    publishLocalStream();
    return cameraEnabled;
  }

  async function replaceMic(deviceId: string): Promise<string | null> {
    try {
      const switched = await room.switchActiveDevice('audioinput', deviceId);
      if (!switched) return null;

      const label =
        room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track?.mediaStreamTrack
          .label ?? '';

      console.log('[VC Audio] replaceMic', { deviceId, label });
      publishLocalStream();
      return label || null;
    } catch (error) {
      console.error('[VC Audio] replaceMic gagal:', error);
      handlers.onError?.('Gagal mengganti mikrofon. Coba pilih perangkat lain.');
      return null;
    }
  }

  /* ---------------------------- Screen (film) ----------------------------- */

  async function publishScreenStream(stream: MediaStream): Promise<void> {
    if (destroyed) return;
    if (room.state !== ConnectionState.Connected) {
      // Room belum join (VC belum dimulai): terbitkan begitu start() selesai.
      pendingScreenStream = stream;
      return;
    }

    for (const track of stream.getTracks()) {
      if (track.readyState === 'ended') continue;
      const alreadyPublished = room.localParticipant
        .getTrackPublications()
        .some(
          (publication) =>
            publication.source === Track.Source.ScreenShare &&
            publication.track?.mediaStreamTrack === track,
        );
      if (alreadyPublished) continue;

      try {
        if (track.kind === 'video') {
          (track as MediaStreamTrack & { contentHint: string }).contentHint = 'detail';
          await room.localParticipant.publishTrack(track, {
            source: Track.Source.ScreenShare,
            name: 'film',
            simulcast: false,
            degradationPreference: 'balanced',
            videoEncoding: { maxBitrate: 3_000_000, maxFramerate: 30 },
          });
        } else {
          await room.localParticipant.publishTrack(track, {
            source: Track.Source.ScreenShare,
            name: 'film-audio',
          });
        }
      } catch (error) {
        console.error('[Oncam] Gagal menerbitkan track film:', error);
        handlers.onError?.('Gagal menerbitkan tayangan film ke video call.');
      }
    }
  }

  async function unpublishScreenStream(): Promise<void> {
    pendingScreenStream = null;
    for (const publication of room.localParticipant.getTrackPublications()) {
      if (publication.source !== Track.Source.ScreenShare) continue;
      const mediaTrack = publication.track?.mediaStreamTrack;
      if (!mediaTrack) continue;
      // stopOnUnpublish=false: track adalah milik captureStream main.ts.
      await room.localParticipant.unpublishTrack(mediaTrack, false).catch(() => undefined);
    }
  }

  async function hangup(): Promise<void> {
    if (destroyed) return;
    destroyed = true;
    started = false;
    pendingScreenStream = null;

    try {
      await room.localParticipant.setMicrophoneEnabled(false);
      await room.localParticipant.setCameraEnabled(false);
    } catch (error) {
      console.warn('[Oncam] Gagal mematikan track lokal:', error);
    }

    try {
      await room.disconnect();
    } catch (error) {
      console.error('[Oncam] Gagal memutus koneksi LiveKit:', error);
    }

    clearRemoteTracks();
    setStatus('idle');
  }

  return {
    start,
    toggleMic,
    toggleCamera,
    replaceMic,
    publishScreenStream,
    unpublishScreenStream,
    hangup,
    isActive: () => started && !destroyed,
    isMicEnabled: () => micEnabled,
  };
}
