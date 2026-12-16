import {
  clearOncamSignaling,
  getOncamOffer,
  publishOncamDescription,
  pushOncamCandidate,
  setOncamParticipant,
  subscribeOncamCandidates,
  subscribeOncamDescription,
  subscribeOncamParticipants,
  type OncamCandidatePayload,
  type OncamDescriptionPayload,
  type OncamPeer,
} from './firebase';
import { createOncamRtcConfiguration, getOncamConstraints } from './webrtcConfig';
import { createSessionId } from './utils';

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
  onLocalStream?: (stream: MediaStream) => void;
  onRemoteStream?: (stream: MediaStream) => void;
  onRemoteAudioTrack?: (track: MediaStreamTrack, stream: MediaStream) => void;
  onAudioPlaybackBlocked?: () => void;
}

export interface OncamSession {
  start: () => Promise<void>;
  toggleMic: () => boolean;
  toggleCamera: () => boolean;
  replaceMic: (deviceId: string) => Promise<string | null>;
  hangup: () => Promise<void>;
  isActive: () => boolean;
  isMicEnabled: () => boolean;
}

/* -------------------------------------------------------------------------- */
/*                              Error messaging                               */
/* -------------------------------------------------------------------------- */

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
 * Composable-style controller untuk video call 1-on-1.
 * Setara dengan custom hook di React, tetapi dibuat sebagai factory function
 * karena proyek ini memakai vanilla TypeScript.
 */
export function createOncamSession(
  roomId: string,
  userId: string,
  name: string,
  handlers: OncamHandlers,
): OncamSession {
  let peer: RTCPeerConnection | null = null;
  let localStream: MediaStream | null = null;
  let remoteStream: MediaStream | null = null;

  let sessionId = createSessionId();
  let role: OncamPeer | null = null;
  let status: OncamStatus = 'idle';
  let started = false;
  let destroyed = false;
  let applyingDescription = false;
  let remoteDescriptionSet = false;
  let sawPartner = false;

  let micEnabled = true;
  let cameraEnabled = true;

  let pendingOffer: OncamDescriptionPayload | null = null;
  const pendingCandidates: Array<{ sessionId: string; candidate: RTCIceCandidateInit }> = [];
  const seenCandidateKeys = new Set<string>();
  const unsubs: Array<() => void> = [];

  function setStatus(next: OncamStatus, detail?: string): void {
    if (status === next && !detail) return;
    status = next;
    handlers.onStatus?.(next, detail);
  }

  function stopLocalStream(): void {
    if (!localStream) return;
    for (const track of localStream.getTracks()) {
      try {
        track.stop();
      } catch (error) {
        console.warn('[Oncam] Gagal menghentikan track:', error);
      }
    }
    localStream = null;
  }

  function teardownPeer(): void {
    if (peer) {
      peer.onicecandidate = null;
      peer.ontrack = null;
      peer.onconnectionstatechange = null;
      peer.close();
      peer = null;
    }
    remoteStream = null;
    remoteDescriptionSet = false;
    applyingDescription = false;
    pendingOffer = null;
    pendingCandidates.length = 0;
  }

  function addLocalTracks(pc: RTCPeerConnection): void {
    if (!localStream) return;
    for (const track of localStream.getTracks()) {
      pc.addTrack(track, localStream);
    }
  }

  function bindPeer(pc: RTCPeerConnection): void {
    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      void pushOncamCandidate(
        roomId,
        role ?? 'caller',
        {
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid,
          sdpMLineIndex: event.candidate.sdpMLineIndex,
          usernameFragment: event.candidate.usernameFragment,
        },
        userId,
        sessionId,
      ).catch((error: unknown) => console.error('[Oncam] Gagal kirim ICE:', error));
    };

    pc.ontrack = (event) => {
      // Map track secara eksplisit ke stream remote VC (terpisah dari stream film).
      const inbound = event.streams?.[0];
      if (inbound) {
        remoteStream = inbound;
      } else {
        if (!remoteStream) remoteStream = new MediaStream();
        const exists = remoteStream.getTracks().some((track) => track.id === event.track.id);
        if (!exists) remoteStream.addTrack(event.track);
      }

      const track = event.track;
      console.log('[VC Audio] ontrack', {
        kind: track.kind,
        id: track.id,
        enabled: track.enabled,
        muted: track.muted,
        readyState: track.readyState,
        fromStreamId: inbound?.id ?? remoteStream?.id ?? null,
      });

      if (remoteStream) {
        handlers.onRemoteStream?.(remoteStream);
        if (track.kind === 'audio') {
          handlers.onRemoteAudioTrack?.(track, remoteStream);
        }
      }
    };

    pc.onconnectionstatechange = () => {
      switch (pc.connectionState) {
        case 'connected':
          setStatus('connected');
          break;
        case 'connecting':
          setStatus('connecting');
          break;
        case 'disconnected':
          setStatus('reconnecting');
          break;
        case 'failed':
          setStatus('failed', 'Koneksi video call gagal. Coba mulai lagi.');
          break;
        case 'closed':
          break;
        default:
          break;
      }
    };
  }

  async function reportConnectedMode(pc: RTCPeerConnection): Promise<void> {
    try {
      const stats = await pc.getStats();
      let mode: 'P2P' | 'Relay' | null = null;
      stats.forEach((report) => {
        if (report.type !== 'candidate-pair') return;
        const pair = report as RTCStats & {
          state?: string;
          nominated?: boolean;
          selected?: boolean;
          localCandidateId?: string;
          remoteCandidateId?: string;
        };
        const selected = pair.nominated || pair.selected || pair.state === 'succeeded';
        if (!selected) return;
        const local = pair.localCandidateId ? (stats.get(pair.localCandidateId) as (RTCStats & { candidateType?: string }) | undefined) : undefined;
        const remote = pair.remoteCandidateId ? (stats.get(pair.remoteCandidateId) as (RTCStats & { candidateType?: string }) | undefined) : undefined;
        const relay = local?.candidateType === 'relay' || remote?.candidateType === 'relay';
        mode = relay ? 'Relay' : 'P2P';
      });
      setStatus('connected', mode ? `Terhubung (${mode})` : 'Terhubung');
      console.log('[WebRTC][Oncam] connected mode:', mode ?? 'unknown');
    } catch {
      setStatus('connected', 'Terhubung');
    }
  }

  function bindIceConnectionState(pc: RTCPeerConnection): void {
    pc.oniceconnectionstatechange = () => {
      const s = pc.iceConnectionState;
      console.log('[WebRTC][Oncam] iceConnectionState:', s);
      if (s === 'checking') {
        setStatus('connecting', 'Menghubungkan jaringan...');
      } else if (s === 'connected' || s === 'completed') {
        void reportConnectedMode(pc);
      } else if (s === 'failed') {
        setStatus('failed', 'Gagal menembus jaringan — coba refresh atau periksa konfigurasi TURN');
      }
    };
  }

  async function tuneSenderBitrates(pc: RTCPeerConnection): Promise<void> {
    for (const sender of pc.getSenders()) {
      const track = sender.track;
      if (!track) continue;
      try {
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) {
          params.encodings = [{}];
        }
        if (track.kind === 'video') {
          params.encodings[0].maxBitrate = 250_000;
          params.encodings[0].maxFramerate = 20;
        } else if (track.kind === 'audio') {
          params.encodings[0].maxBitrate = 32_000;
        }
        await sender.setParameters(params);
      } catch (error) {
        console.warn('[VC Audio] Gagal set sender parameters:', error);
      }
    }
  }

  function createPeer(): RTCPeerConnection {
    const pc = new RTCPeerConnection(createOncamRtcConfiguration());
    peer = pc;
    addLocalTracks(pc);
    bindPeer(pc);
    bindIceConnectionState(pc);
    void tuneSenderBitrates(pc);
    return pc;
  }

  async function flushCandidates(): Promise<void> {
    if (!peer || !remoteDescriptionSet) return;

    for (const item of pendingCandidates) {
      if (item.sessionId !== sessionId) continue;
      try {
        await peer.addIceCandidate(item.candidate);
      } catch (error) {
        console.warn('[Oncam] ICE candidate dilewati:', error);
      }
    }
    pendingCandidates.length = 0;
  }

  function handleCandidateRecord(record: Record<string, OncamCandidatePayload>): void {
    for (const [key, payload] of Object.entries(record)) {
      if (payload.from === userId || seenCandidateKeys.has(key)) continue;
      seenCandidateKeys.add(key);

      const candidate: RTCIceCandidateInit = {
        candidate: payload.candidate,
        sdpMid: payload.sdpMid,
        sdpMLineIndex: payload.sdpMLineIndex,
        usernameFragment: payload.usernameFragment,
      };

      if (!remoteDescriptionSet || payload.sessionId !== sessionId) {
        pendingCandidates.push({ sessionId: payload.sessionId, candidate });
        continue;
      }

      void peer?.addIceCandidate(candidate).catch((error: unknown) => {
        console.warn('[Oncam] Gagal menambah ICE candidate:', error);
      });
    }
  }

  async function publishDescription(
    type: 'offer' | 'answer',
    sdp: string,
  ): Promise<void> {
    await publishOncamDescription(roomId, {
      type,
      sdp,
      from: userId,
      sessionId,
      createdAt: Date.now(),
    });
  }

  /* --------------------------------- Caller -------------------------------- */

  async function call(): Promise<void> {
    role = 'caller';
    const pc = createPeer();

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (!pc.localDescription) return;

      await publishDescription('offer', pc.localDescription.sdp);
      setStatus('waiting');
    } catch (error) {
      console.error('[Oncam] Gagal membuat offer:', error);
      setStatus('failed', 'Gagal membuat penawaran video call.');
      handlers.onError?.('Gagal memulai panggilan. Coba lagi.');
    }
  }

  /* --------------------------------- Callee -------------------------------- */

  async function answer(offer: OncamDescriptionPayload): Promise<void> {
    if (destroyed) return;

    if (applyingDescription) {
      pendingOffer = offer;
      return;
    }

    applyingDescription = true;
    try {
      sessionId = offer.sessionId;
      role = 'callee';

      const pc = peer ?? createPeer();
      await pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
      remoteDescriptionSet = true;
      await flushCandidates();

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      if (!pc.localDescription) return;

      await publishDescription('answer', pc.localDescription.sdp);
      setStatus('connecting');
    } catch (error) {
      console.error('[Oncam] Gagal menjawab offer:', error);
      setStatus('failed', 'Penawaran video call tidak valid.');
      handlers.onError?.('Gagal bergabung ke panggilan. Coba lagi.');
    } finally {
      applyingDescription = false;
      if (pendingOffer) {
        const next = pendingOffer;
        pendingOffer = null;
        void answer(next);
      }
    }
  }

  /* ------------------------------ Subscriptions ----------------------------- */

  function subscribeSignaling(): void {
    // Jawaban untuk caller.
    unsubs.push(
      subscribeOncamDescription(roomId, 'answer', (payload) => {
        if (!payload || payload.from === userId || role !== 'caller') return;
        if (payload.sessionId !== sessionId || !peer) return;
        if (peer.signalingState !== 'have-local-offer') return;

        void (async () => {
          try {
            await peer!.setRemoteDescription({ type: 'answer', sdp: payload.sdp });
            remoteDescriptionSet = true;
            await flushCandidates();
            setStatus('connecting');
          } catch (error) {
            console.error('[Oncam] Gagal menerapkan answer:', error);
            setStatus('failed', 'Jawaban panggilan tidak valid.');
          }
        })();
      }),
    );

    // Offer masuk (juga dipakai untuk glare / dua orang start bersamaan).
    unsubs.push(
      subscribeOncamDescription(roomId, 'offer', (payload) => {
        if (!payload || payload.from === userId) return;
        if (payload.sessionId === sessionId) return;

        void (async () => {
          // Glare: dua offer aktif. userId lebih kecil yang mengalah (jadi callee).
          if (role === 'caller' && peer) {
            const ourOffer = await getOncamOffer(roomId).catch(() => null);
            if (ourOffer?.from === userId) {
              if (userId > payload.from) return;
              teardownPeer();
              seenCandidateKeys.clear();
            }
          }
          await answer(payload);
        })();
      }),
    );

    // ICE dari kedua pool; filter by from & sessionId.
    unsubs.push(
      subscribeOncamCandidates(roomId, 'caller', handleCandidateRecord),
      subscribeOncamCandidates(roomId, 'callee', handleCandidateRecord),
    );

    // Deteksi lawan bicara keluar / hangup.
    unsubs.push(
      subscribeOncamParticipants(roomId, (participants) => {
        const partner = Object.values(participants).find(
          (participant) => participant.userId !== userId,
        );

        if (partner) {
          sawPartner = true;
          return;
        }

        if (sawPartner && !destroyed) {
          sawPartner = false;
          teardownPeer();
          stopLocalStream();
          // Tandai sesi selesai agar tombol "Mulai VC" bisa membuat sesi baru.
          destroyed = true;
          started = false;
          setStatus('waiting', 'Lawan bicara keluar dari panggilan.');
        }
      }),
    );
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

    try {
      localStream = await navigator.mediaDevices.getUserMedia(getOncamConstraints());
      const audioTrack = localStream.getAudioTracks()[0] ?? null;
      console.log('[VC Audio] local mic acquired', {
        label: audioTrack?.label ?? '(none)',
        enabled: audioTrack?.enabled ?? null,
        readyState: audioTrack?.readyState ?? null,
        settings: audioTrack?.getSettings?.() ?? null,
      });
    } catch (error) {
      started = false;
      setStatus('failed');
      handlers.onError?.(describeMediaError(error));
      return;
    }

    if (destroyed) {
      stopLocalStream();
      return;
    }

    handlers.onLocalStream?.(localStream);
    subscribeSignaling();

    try {
      await setOncamParticipant(roomId, { userId, name, joinedAt: Date.now(), micMuted: !micEnabled });
    } catch (error) {
      console.error('[Oncam] Gagal mendaftarkan peserta:', error);
    }

    // Sudah ada offer menunggu → gabung sebagai callee; jika tidak, buat offer baru.
    const existingOffer = await getOncamOffer(roomId).catch(() => null);
    if (existingOffer && existingOffer.from !== userId && existingOffer.type === 'offer') {
      await answer(existingOffer);
    } else {
      await call();
    }
  }

  function toggleMic(): boolean {
    micEnabled = !micEnabled;
    for (const track of localStream?.getAudioTracks() ?? []) {
      track.enabled = micEnabled;
    }
    const activeTrack = localStream?.getAudioTracks()[0] ?? null;
    console.log('[VC Audio] toggleMic', {
      micEnabled,
      trackLabel: activeTrack?.label ?? '(none)',
      trackEnabled: activeTrack?.enabled ?? null,
    });
    return micEnabled;
  }

  function toggleCamera(): boolean {
    cameraEnabled = !cameraEnabled;
    for (const track of localStream?.getVideoTracks() ?? []) {
      track.enabled = cameraEnabled;
    }
    return cameraEnabled;
  }

  async function replaceMic(deviceId: string): Promise<string | null> {
    if (!navigator.mediaDevices?.getUserMedia) return null;
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: { exact: deviceId },
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      const newTrack = newStream.getAudioTracks()[0];
      if (!newTrack) return null;

      newTrack.enabled = micEnabled;

      const oldTrack = localStream?.getAudioTracks()[0] ?? null;
      if (peer) {
        for (const sender of peer.getSenders()) {
          if (sender.track?.kind === 'audio') {
            await sender.replaceTrack(newTrack);
          }
        }
      }

      if (localStream) {
        if (oldTrack) {
          localStream.removeTrack(oldTrack);
          try { oldTrack.stop(); } catch { /* ignore */ }
        }
        localStream.addTrack(newTrack);
      } else {
        localStream = newStream;
      }

      if (peer) {
        void tuneSenderBitrates(peer);
      }

      console.log('[VC Audio] replaceMic', {
        deviceId,
        label: newTrack.label,
        enabled: newTrack.enabled,
      });

      handlers.onLocalStream?.(localStream);
      return newTrack.label || null;
    } catch (error) {
      console.error('[VC Audio] replaceMic gagal:', error);
      handlers.onError?.('Gagal mengganti mikrofon. Coba pilih perangkat lain.');
      return null;
    }
  }

  async function hangup(): Promise<void> {
    if (destroyed) return;
    destroyed = true;
    started = false;

    for (const unsubscribe of unsubs) {
      try {
        unsubscribe();
      } catch (error) {
        console.error('[Oncam] Gagal unsubscribe:', error);
      }
    }
    unsubs.length = 0;

    teardownPeer();
    stopLocalStream();
    setStatus('idle');

    try {
      await clearOncamSignaling(roomId);
    } catch (error) {
      console.error('[Oncam] Gagal membersihkan signaling:', error);
    }
  }

  return {
    start,
    toggleMic,
    toggleCamera,
    replaceMic,
    hangup,
    isActive: () => started && !destroyed,
    isMicEnabled: () => micEnabled,
  };
}
