import {
  announceViewer,
  clearPeerSignaling,
  clearWebRtc,
  publishAnswer,
  publishOffer,
  pushIceCandidate,
  removeViewer,
  subscribeAnswer,
  subscribeIceCandidates,
  subscribeOffer,
  subscribeViewer,
} from './firebase';
import type {
  IceCandidatePayload,
  SessionDescriptionPayload,
  ViewerSignal,
} from './firebase';
import { createSessionId, debugLog } from './utils';
import { createFilmRtcConfiguration } from './webrtcConfig';

export type WebRtcRole = 'host' | 'viewer';

export type WebRtcStatus =
  | 'idle'
  | 'waiting'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'failed'
  | 'unsupported';

export interface WebRtcSyncState {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
}

export interface SubtitlePayload {
  vtt: string;
  label: string;
}

export type ViewerControlAction = 'play' | 'pause' | 'seek';

export interface WebRtcHandlers {
  onStatus?: (status: WebRtcStatus, detail?: string) => void;
  onRemoteStream?: (stream: MediaStream) => void;
  onSync?: (state: WebRtcSyncState) => void;
  onSubtitle?: (subtitle: SubtitlePayload | null) => void;
  onControl?: (action: ViewerControlAction, time?: number) => void;
}

export interface WebRtcSession {
  start: () => void;
  setHostStream: (stream: MediaStream | null) => void;
  sendSubtitle: (subtitle: SubtitlePayload) => void;
  clearSubtitle: () => void;
  sendSync: (state: WebRtcSyncState) => void;
  sendControl: (action: ViewerControlAction, time?: number) => boolean;
  destroy: () => Promise<void>;
}

type SyncMessage = { type: 'sync' } & WebRtcSyncState;
type SubtitleMessage = { type: 'subtitle'; vtt: string; label: string };
type ClearSubtitleMessage = { type: 'clear-subtitle' };
type ControlMessage = { type: 'control'; action: ViewerControlAction; time?: number };

export function createWebRtcSession(
  roomId: string,
  role: WebRtcRole,
  userId: string,
  name: string,
  handlers: WebRtcHandlers,
): WebRtcSession {
  let peer: RTCPeerConnection | null = null;
  let channel: RTCDataChannel | null = null;
  let hostStream: MediaStream | null = null;
  let sessionId = '';
  let viewerJoinedAt = 0;
  let setupToken = 0;
  let setupQueue: Promise<void> = Promise.resolve();
  let destroyed = false;
  let started = false;

  let status: WebRtcStatus = 'idle';
  let remoteDescriptionSet = false;
  let applyingOffer = false;
  let pendingOffer: SessionDescriptionPayload | null = null;
  let negotiating = false;
  let negotiationQueued = false;

  let lastSubtitle: SubtitlePayload | null = null;
  let lastSync: WebRtcSyncState | null = null;
  let lastRemoteStream: MediaStream | null = null;

  const unsubs: Array<() => void> = [];
  const seenCandidateKeys = new Set<string>();
  const pendingCandidates: Array<{ sessionId: string; candidate: RTCIceCandidateInit }> = [];

  function setStatus(next: WebRtcStatus, detail?: string): void {
    if (status === next && !detail) return;
    status = next;
    handlers.onStatus?.(next, detail);
  }

  function sendJson(payload: SyncMessage | SubtitleMessage | ClearSubtitleMessage | ControlMessage): boolean {
    if (!channel || channel.readyState !== 'open') return false;
    try {
      channel.send(JSON.stringify(payload));
      return true;
    } catch (error) {
      console.error('[WebRTC] Gagal mengirim data channel:', error);
      return false;
    }
  }

  function handleMessage(raw: unknown): void {
    if (typeof raw !== 'string') return;

    let message: unknown;
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    if (!message || typeof message !== 'object') return;

    const typed = message as { type?: string };

    if (role === 'host' && typed.type === 'control') {
      const control = message as ControlMessage;
      if (control.action === 'play' || control.action === 'pause' || control.action === 'seek') {
        handlers.onControl?.(control.action, control.time);
      }
      return;
    }

    if (role === 'viewer') {
      if (typed.type === 'sync') {
        const sync = message as SyncMessage;
        if (typeof sync.currentTime === 'number' && typeof sync.duration === 'number') {
          handlers.onSync?.({
            currentTime: sync.currentTime,
            duration: sync.duration,
            isPlaying: Boolean(sync.isPlaying),
          });
        }
        return;
      }

      if (typed.type === 'subtitle') {
        const subtitle = message as SubtitleMessage;
        if (typeof subtitle.vtt === 'string') {
          handlers.onSubtitle?.({ vtt: subtitle.vtt, label: subtitle.label || 'Subtitle host' });
        }
        return;
      }

      if (typed.type === 'clear-subtitle') {
        handlers.onSubtitle?.(null);
      }
    }
  }

  function bindChannel(nextChannel: RTCDataChannel): void {
    channel = nextChannel;

    nextChannel.onopen = () => {
      if (status !== 'connected') setStatus('connected');
      if (role === 'host') {
        if (lastSubtitle) sendJson({ type: 'subtitle', ...lastSubtitle });
        if (lastSync) sendJson({ type: 'sync', ...lastSync });
      }
    };

    nextChannel.onclose = () => {
      if (role === 'host') setStatus('reconnecting', 'Data channel tertutup');
    };

    nextChannel.onerror = (event) => {
      console.error('[WebRTC] Data channel error:', event);
    };

    nextChannel.onmessage = (event) => handleMessage(event.data);
  }

  function updateConnectionState(pc: RTCPeerConnection): void {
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
        setStatus('failed', 'Koneksi peer gagal');
        break;
      case 'closed':
        break;
      default:
        break;
    }
  }

  function resetPeerState(preserveCandidates = false): void {
    if (!preserveCandidates) {
      seenCandidateKeys.clear();
      pendingCandidates.length = 0;
    }
    remoteDescriptionSet = false;
    applyingOffer = false;
    pendingOffer = null;
    negotiating = false;
    negotiationQueued = false;
    lastRemoteStream = null;
    sessionId = '';
  }

  function teardownPeer(preserveCandidates = false): void {
    if (peer) {
      peer.onicecandidate = null;
      peer.ontrack = null;
      peer.ondatachannel = null;
      peer.onconnectionstatechange = null;
      peer.onnegotiationneeded = null;
      peer.close();
      peer = null;
    }
    if (channel) {
      channel.onopen = null;
      channel.onclose = null;
      channel.onerror = null;
      channel.onmessage = null;
      channel.close();
      channel = null;
    }
    resetPeerState(preserveCandidates);
  }

  /* ------------------------------- Host side ------------------------------- */

  function addHostTracks(): void {
    if (!peer || !hostStream) return;

    for (const track of hostStream.getTracks()) {
      const existing = peer.getSenders().find((sender) => sender.track?.kind === track.kind);
      if (existing) {
        void existing.replaceTrack(track).catch((error: unknown) => {
          console.error('[WebRTC] Gagal replaceTrack:', error);
        });
      } else {
        peer.addTrack(track, hostStream);
      }
    }
  }

  async function negotiate(): Promise<void> {
    if (role !== 'host' || !peer || destroyed) return;

    if (peer.signalingState !== 'stable' || negotiating) {
      negotiationQueued = true;
      return;
    }

    negotiating = true;
    try {
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      if (!peer.localDescription) return;

      await publishOffer(roomId, peer.localDescription.sdp, userId, sessionId);
      setStatus('connecting');
    } catch (error) {
      console.error('[WebRTC] Gagal membuat offer:', error);
      setStatus('failed', 'Gagal membuat penawaran WebRTC');
    } finally {
      negotiating = false;
      if (negotiationQueued && peer?.signalingState === 'stable') {
        negotiationQueued = false;
        void negotiate();
      }
    }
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
    } catch {
      setStatus('connected', 'Terhubung');
    }
  }

  function bindIceConnectionState(pc: RTCPeerConnection): void {
    pc.oniceconnectionstatechange = () => {
      const s = pc.iceConnectionState;
      debugLog('[WebRTC] iceConnectionState:', s);
      if (s === 'checking') {
        setStatus('connecting', 'Menghubungkan jaringan...');
      } else if (s === 'connected' || s === 'completed') {
        void reportConnectedMode(pc);
      } else if (s === 'failed') {
        setStatus('failed', 'Gagal menembus jaringan (NAT ketat). Coba mode Link/URL Video agar tetap lancar tanpa relay.');
      }
    };
  }

  function createHostPeer(): void {
    sessionId = createSessionId();
    const pc = new RTCPeerConnection(createFilmRtcConfiguration());
    peer = pc;

    bindChannel(pc.createDataChannel('nobar-sync', { ordered: true }));
    addHostTracks();

    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      void pushIceCandidate(
        roomId,
        'host',
        {
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid,
          sdpMLineIndex: event.candidate.sdpMLineIndex,
          usernameFragment: event.candidate.usernameFragment,
        },
        userId,
        sessionId,
      ).catch((error: unknown) => console.error('[WebRTC] Gagal mengirim ICE host:', error));
    };

    pc.onnegotiationneeded = () => {
      void negotiate();
    };

    pc.onconnectionstatechange = () => updateConnectionState(pc);
    bindIceConnectionState(pc);
  }

  function enqueueSetup(task: () => Promise<void>): void {
    setupQueue = setupQueue
      .then(task)
      .catch((error: unknown) => console.error('[WebRTC] Setup gagal:', error));
  }

  async function prepareHostPeer(viewer: ViewerSignal): Promise<void> {
    const token = ++setupToken;
    teardownPeer();
    setStatus('connecting');

    await clearPeerSignaling(roomId).catch((error: unknown) => {
      console.error('[WebRTC] Gagal membersihkan sinyal lama:', error);
    });

    if (destroyed || token !== setupToken) return;

    viewerJoinedAt = viewer.joinedAt;
    createHostPeer();
    setStatus('connecting');
  }

  async function handleAnswer(answer: SessionDescriptionPayload | null): Promise<void> {
    if (role !== 'host' || !peer || !answer || answer.from === userId) return;
    if (answer.sessionId !== sessionId) return;
    if (peer.signalingState !== 'have-local-offer') return;

    try {
      await peer.setRemoteDescription({ type: 'answer', sdp: answer.sdp });
      remoteDescriptionSet = true;
      await flushCandidates();
      if (negotiationQueued) {
        negotiationQueued = false;
        void negotiate();
      }
    } catch (error) {
      console.error('[WebRTC] Gagal menerapkan answer:', error);
      setStatus('failed', 'Jawaban host tidak valid');
    }
  }

  /* ------------------------------ Viewer side ------------------------------ */

  function createViewerPeer(): void {
    const pc = new RTCPeerConnection(createFilmRtcConfiguration());
    peer = pc;

    pc.ontrack = (event) => {
      const stream = event.streams[0] ?? new MediaStream([event.track]);
      if (stream === lastRemoteStream) return;
      lastRemoteStream = stream;
      handlers.onRemoteStream?.(stream);
    };

    pc.ondatachannel = (event) => bindChannel(event.channel);

    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      void pushIceCandidate(
        roomId,
        'viewer',
        {
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid,
          sdpMLineIndex: event.candidate.sdpMLineIndex,
          usernameFragment: event.candidate.usernameFragment,
        },
        userId,
        sessionId,
      ).catch((error: unknown) => console.error('[WebRTC] Gagal mengirim ICE viewer:', error));
    };

    pc.onconnectionstatechange = () => updateConnectionState(pc);
    bindIceConnectionState(pc);
  }

  async function handleOffer(offer: SessionDescriptionPayload | null): Promise<void> {
    if (!offer || offer.from === userId || destroyed) return;

    // Offer baru (termasuk sesi/generasi baru) harus menunggu offer yang sedang diproses.
    if (applyingOffer) {
      pendingOffer = offer;
      return;
    }

    if (offer.sessionId !== sessionId) {
      teardownPeer(true);
      sessionId = offer.sessionId;
      createViewerPeer();
      setStatus('connecting');
    }

    if (!peer) return;

    applyingOffer = true;
    try {
      await peer.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
      remoteDescriptionSet = true;
      await flushCandidates();

      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      if (!peer.localDescription) return;

      await publishAnswer(roomId, peer.localDescription.sdp, userId, sessionId);
      setStatus('connecting');
    } catch (error) {
      console.error('[WebRTC] Gagal menerapkan offer:', error);
      setStatus('failed', 'Penawaran host tidak valid');
    } finally {
      applyingOffer = false;
      if (pendingOffer) {
        const next = pendingOffer;
        pendingOffer = null;
        void handleOffer(next);
      }
    }
  }

  /* ---------------------------- ICE candidates ----------------------------- */

  async function flushCandidates(): Promise<void> {
    if (!peer || !remoteDescriptionSet) return;

    for (const pending of pendingCandidates) {
      if (pending.sessionId !== sessionId) continue;
      try {
        await peer.addIceCandidate(pending.candidate);
      } catch (error) {
        console.warn('[WebRTC] ICE candidate dilewati:', error);
      }
    }
    pendingCandidates.length = 0;
  }

  function addRemoteCandidates(record: Record<string, IceCandidatePayload>): void {
    for (const [key, payload] of Object.entries(record)) {
      if (payload.from === userId) continue;
      if (seenCandidateKeys.has(key)) continue;
      seenCandidateKeys.add(key);

      const candidate: RTCIceCandidateInit = {
        candidate: payload.candidate,
        sdpMid: payload.sdpMid,
        sdpMLineIndex: payload.sdpMLineIndex,
        usernameFragment: payload.usernameFragment,
      };

      if (!remoteDescriptionSet || payload.sessionId !== sessionId) {
        // Candidate bisa tiba sebelum offer/answer. Simpan dulu, saring saat flush.
        pendingCandidates.push({ sessionId: payload.sessionId, candidate });
        continue;
      }

      void peer?.addIceCandidate(candidate).catch((error: unknown) => {
        console.warn('[WebRTC] Gagal menambah ICE candidate:', error);
      });
    }
  }

  /* -------------------------------- Public -------------------------------- */

  function start(): void {
    if (destroyed || started) return;
    started = true;

    if (role === 'host') {
      setStatus('waiting');

      unsubs.push(
        subscribeViewer(roomId, (viewer) => {
          if (!viewer || viewer.userId === userId) {
            viewerJoinedAt = 0;
            enqueueSetup(() => prepareHostPeerViewerCleared());
            return;
          }

          if (viewer.joinedAt !== viewerJoinedAt) {
            viewerJoinedAt = viewer.joinedAt;
            enqueueSetup(() => prepareHostPeer(viewer));
          }
        }),
      );

      unsubs.push(
        subscribeAnswer(roomId, (answer) => {
          void handleAnswer(answer);
        }),
      );

      unsubs.push(
        subscribeIceCandidates(roomId, 'viewer', (candidates) => {
          addRemoteCandidates(candidates);
        }),
      );
      return;
    }

    setStatus('waiting');

    unsubs.push(
      subscribeOffer(roomId, (offer) => {
        void handleOffer(offer);
      }),
    );

    unsubs.push(
      subscribeIceCandidates(roomId, 'host', (candidates) => {
        addRemoteCandidates(candidates);
      }),
    );

    void (async () => {
      await clearPeerSignaling(roomId).catch((error: unknown) => {
        console.error('[WebRTC] Gagal membersihkan sinyal lama:', error);
      });
      if (destroyed) return;
      await announceViewer(roomId, userId, name).catch((error: unknown) => {
        console.error('[WebRTC] Gagal mengumumkan viewer:', error);
      });
    })();
  }

  async function prepareHostPeerViewerCleared(): Promise<void> {
    setupToken += 1;
    teardownPeer();
    setStatus('waiting');
    await clearPeerSignaling(roomId).catch((error: unknown) => {
      console.error('[WebRTC] Gagal membersihkan sinyal viewer keluar:', error);
    });
  }

  function setHostStream(stream: MediaStream | null): void {
    hostStream = stream;
    if (role !== 'host') return;
    if (peer) {
      addHostTracks();
    } else if (viewerJoinedAt) {
      createHostPeer();
    }
  }

  function sendSubtitle(subtitle: SubtitlePayload): void {
    lastSubtitle = subtitle;
    if (role === 'host') {
      sendJson({ type: 'subtitle', vtt: subtitle.vtt, label: subtitle.label });
    }
  }

  function clearSubtitle(): void {
    lastSubtitle = null;
    if (role === 'host') {
      sendJson({ type: 'clear-subtitle' });
    }
  }

  function sendSync(state: WebRtcSyncState): void {
    lastSync = state;
    if (role === 'host') {
      sendJson({ type: 'sync', ...state });
    }
  }

  function sendControl(action: ViewerControlAction, time?: number): boolean {
    if (role !== 'viewer') return false;
    return sendJson({ type: 'control', action, time });
  }

  async function destroy(): Promise<void> {
    destroyed = true;
    setupToken += 1;
    unsubs.forEach((unsubscribe) => {
      try {
        unsubscribe();
      } catch (error) {
        console.error('[WebRTC] Cleanup subscription gagal:', error);
      }
    });
    unsubs.length = 0;
    teardownPeer();

    try {
      if (role === 'viewer') {
        await removeViewer(roomId, userId);
      } else {
        await clearWebRtc(roomId);
      }
    } catch (error) {
      console.error('[WebRTC] Gagal membersihkan sinyal:', error);
    }
  }

  return {
    start,
    setHostStream,
    sendSubtitle,
    clearSubtitle,
    sendSync,
    sendControl,
    destroy,
  };
}
