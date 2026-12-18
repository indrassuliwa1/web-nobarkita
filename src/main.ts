import './style.css';
import {
  Captions,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Copy,
  createIcons,
  Film,
  FolderOpen,
  Heart,
  Home,
  Info,
  Link2,
  Lock,
  LogIn,
  LogOut,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  MoonStar,
  Mountain,
  Pause,
  PhoneOff,
  Play,
  PlayCircle,
  Popcorn,
  Send,
  ShieldCheck,
  Sparkles,
  Ticket,
  Sun,
  Sunset,
  Trees,
  TriangleAlert,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide';
import {
  animateChatMessage,
  animateLobbyEntrance,
  hideOverlay,
  pulseElement,
  showOverlay,
  showToast,
  transitionToRoom,
} from './animations';
import {
  attachPresence,
  clearEffects,
  createRoom,
  getRoomMeta,
  isFirebaseConfigured,
  publishEffect,
  publishVideoState,
  removeEffect,
  roomExists,
  sendMessage,
  setOncamParticipant,
  subscribeEffects,
  subscribeMessages,
  subscribePresence,
  subscribeRoomMeta,
  subscribeVideoState,
  updateVideoUrl,
} from './firebase';
import type {
  ChatMessage,
  DonationSettings,
  EffectType,
  Presence,
  RoomEffect,
  RoomMeta,
  VideoState,
} from './types';
import { DEFAULT_DONATION } from './types';
import {
  createSessionId,
  formatTime,
  getRoomFromUrl,
  normalizeRoomCode,
  normalizeStreamUrl,
  readTextFile,
  toVtt,
} from './utils';
import {
  createWebRtcSession,
  type SubtitlePayload,
  type ViewerControlAction,
  type WebRtcRole,
  type WebRtcSession,
  type WebRtcStatus,
  type WebRtcSyncState,
} from './webrtc';
import { createOncamSession, type OncamSession, type OncamStatus } from './oncam';
import type { RemoteAudioTrack, RemoteVideoTrack } from 'livekit-client';

/* -------------------------------------------------------------------------- */
/*                                   Elemen                                   */
/* -------------------------------------------------------------------------- */

function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Elemen #${id} tidak ditemukan di DOM.`);
  return element as T;
}

const lobbyView = getElement<HTMLElement>('lobby-view');
const roomView = getElement<HTMLElement>('room-view');
const configWarning = getElement<HTMLElement>('config-warning');
const navJoinCode = getElement<HTMLButtonElement>('nav-join-code');

/* -------------------------------------------------------------------------- */
/*                              Room Theme Mode                               */
/* -------------------------------------------------------------------------- */

type RoomTheme = 'cozy' | 'midnight' | 'romantic';
const ROOM_THEME_KEY = 'nobarkita:room-theme';

function isRoomTheme(value: string | null): value is RoomTheme {
  return value === 'cozy' || value === 'midnight' || value === 'romantic';
}

function getStoredRoomTheme(): RoomTheme {
  try {
    const value = localStorage.getItem(ROOM_THEME_KEY);
    return isRoomTheme(value) ? value : 'cozy';
  } catch {
    return 'cozy';
  }
}

function applyRoomTheme(theme: RoomTheme): void {
  roomView.dataset.roomTheme = theme;
  document.querySelectorAll<HTMLButtonElement>('.theme-btn[data-theme]').forEach((btn) => {
    const active = btn.dataset.theme === theme;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

function initRoomTheme(): void {
  applyRoomTheme(getStoredRoomTheme());
  document.querySelectorAll<HTMLButtonElement>('.theme-btn[data-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const value = btn.dataset.theme ?? null;
      if (!isRoomTheme(value)) return;
      applyRoomTheme(value);
      try {
        localStorage.setItem(ROOM_THEME_KEY, value);
      } catch {
        /* ignore storage errors */
      }
    });
  });
}

const nicknameInput = getElement<HTMLInputElement>('nickname-input');
const nicknameError = getElement<HTMLElement>('nickname-error');
const createButton = getElement<HTMLButtonElement>('create-button');

const joinHeroButton = getElement<HTMLButtonElement>('join-hero-button');
const joinPanel = getElement<HTMLElement>('join-panel');
const joinForm = getElement<HTMLFormElement>('join-form');
const roomCodeInput = getElement<HTMLInputElement>('room-code-input');
const joinButton = getElement<HTMLButtonElement>('join-button');
const joinNicknameInput = getElement<HTMLInputElement>('join-nickname-input');
const joinNicknameError = getElement<HTMLElement>('join-nickname-error');

const createModal = getElement<HTMLElement>('create-modal');
const createModalClose = getElement<HTMLButtonElement>('create-modal-close');
const createSubmit = getElement<HTMLButtonElement>('create-submit');
const joinModal = getElement<HTMLElement>('join-modal');
const joinModalClose = getElement<HTMLButtonElement>('join-modal-close');

const roomCodeButton = getElement<HTMLButtonElement>('room-code-button');
const roomCodeLabel = getElement<HTMLElement>('room-code-label');
const leaveButton = getElement<HTMLButtonElement>('leave-button');

const presenceIndicator = getElement<HTMLElement>('presence-indicator');
const presenceDot = getElement<HTMLElement>('presence-dot');
const presenceLabel = getElement<HTMLElement>('presence-label');

const video = getElement<HTMLVideoElement>('video-player');
const cinemaCanvas = getElement<HTMLElement>('cinema-canvas');
const effectLayer = getElement<HTMLElement>('effect-layer');
const fxFullscreenButton = getElement<HTMLButtonElement>('fx-fullscreen');
const fxFullscreenOpen = getElement<HTMLElement>('fx-fullscreen-open');
const fxFullscreenClose = getElement<HTMLElement>('fx-fullscreen-close');
const fxJumpscareButton = getElement<HTMLButtonElement>('fx-jumpscare');
const fxBlackoutButton = getElement<HTMLButtonElement>('fx-blackout');
const readyOverlay = getElement<HTMLElement>('ready-overlay');
const readyButton = getElement<HTMLButtonElement>('ready-button');
const readyTitle = getElement<HTMLElement>('ready-title');
const readyDescription = getElement<HTMLElement>('ready-description');
const readyQuick = getElement<HTMLElement>('ready-quick');
const readyPickFile = getElement<HTMLButtonElement>('ready-pick-file');
const readyLinkButton = getElement<HTMLButtonElement>('ready-link');
const videoError = getElement<HTMLElement>('video-error');
const videoErrorText = getElement<HTMLElement>('video-error-text');

const hostSourceTools = getElement<HTMLElement>('host-source-tools');
const hostNote = getElement<HTMLElement>('host-note');
const viewerBar = getElement<HTMLElement>('viewer-bar');
const viewerStatus = getElement<HTMLElement>('viewer-status');
const viewerPlayButton = getElement<HTMLButtonElement>('viewer-play-button');
const viewerSeekInput = getElement<HTMLInputElement>('viewer-seek');
const viewerCurrentTime = getElement<HTMLElement>('viewer-current-time');
const viewerDuration = getElement<HTMLElement>('viewer-duration');
const viewerMuteButton = getElement<HTMLButtonElement>('viewer-mute-button');

const landingView = getElement<HTMLElement>('landing-view');
const appView = getElement<HTMLElement>('app-view');
const mainNavbar = getElement<HTMLElement>('main-navbar');

const donationDownload = document.querySelector<HTMLButtonElement>('#donation-download');

const videoFileInput = getElement<HTMLInputElement>('video-file-input');
const subtitleInput = getElement<HTMLInputElement>('subtitle-input');
const urlForm = getElement<HTMLFormElement>('url-form');
const urlInput = getElement<HTMLInputElement>('url-input');

const messagesList = getElement<HTMLElement>('messages-list');
const chatEmpty = getElement<HTMLElement>('chat-empty');
const chatCount = getElement<HTMLElement>('chat-count');
const chatForm = getElement<HTMLFormElement>('chat-form');
const chatInput = getElement<HTMLInputElement>('chat-input');

const oncamPanel = getElement<HTMLElement>('oncam-panel');
const oncamHeader = getElement<HTMLButtonElement>('oncam-header');
const oncamBody = getElement<HTMLElement>('oncam-body');
const oncamStatus = getElement<HTMLElement>('oncam-status');
const oncamDot = getElement<HTMLElement>('oncam-dot');
const oncamChevronDown = getElement<HTMLElement>('oncam-chevron-down');
const oncamChevronUp = getElement<HTMLElement>('oncam-chevron-up');
const oncamLocalVideo = getElement<HTMLVideoElement>('oncam-local');
const oncamLocalLabel = getElement<HTMLElement>('oncam-local-label');
const oncamRemoteVideo = getElement<HTMLVideoElement>('oncam-remote');
const oncamRemoteLabel = getElement<HTMLElement>('oncam-remote-label');
const oncamRemoteAudio = getElement<HTMLAudioElement>('oncam-remote-audio');
const oncamAudioUnlock = getElement<HTMLButtonElement>('oncam-audio-unlock');
const oncamStartBtn = getElement<HTMLButtonElement>('oncam-start-btn');
const oncamMicBtn = getElement<HTMLButtonElement>('oncam-mic-btn');
const oncamMicDeviceBtn = getElement<HTMLButtonElement>('oncam-mic-device-btn');
const oncamMicDeviceMenu = getElement<HTMLElement>('oncam-mic-device-menu');
const oncamMicSelect = getElement<HTMLSelectElement>('oncam-mic-select');
const oncamCamBtn = getElement<HTMLButtonElement>('oncam-cam-btn');
const oncamHangupBtn = getElement<HTMLButtonElement>('oncam-hangup-btn');

/* -------------------------------------------------------------------------- */
/*                                    State                                   */
/* -------------------------------------------------------------------------- */

const SESSION_KEY = 'nobarkita:session-id';
const NICKNAME_KEY = 'nobarkita:nickname';
const SEEK_TOLERANCE_SECONDS = 1.5;
const REMOTE_FLAG_TIMEOUT_MS = 1200;

function getSessionId(): string {
  let id = sessionStorage.getItem(SESSION_KEY);
  if (!id) {
    id = createSessionId();
    sessionStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

const userId = getSessionId();
let nickname = (localStorage.getItem(NICKNAME_KEY) ?? '').trim();
let activeRoomId: string | null = null;
let partnerName: string | null = null;

let cleanups: Array<() => void> = [];
let leavePresence: (() => Promise<void>) | null = null;

let localObjectUrl: string | null = null;
let subtitleObjectUrl: string | null = null;
let lastAppliedVideoUrl: string | null = null;
let metaInitialized = false;

let chatInitialized = false;
const renderedMessageIds = new Set<string>();

/** Flag anti-loop: true saat perubahan dari Firebase diterapkan ke video lokal. */
let isRemoteAction = false;
let remoteFlagTimer: number | undefined;

let hasInteracted = false;
let pendingRemoteState: VideoState | null = null;

let activeRole: WebRtcRole | null = null;
let rtcSession: WebRtcSession | null = null;
let remoteStream: MediaStream | null = null;
let hostCaptureStream: MediaStream | null = null;
/** Track film dari LiveKit (screen share). Diprioritaskan atas P2P manual. */
let livekitFilmVideoTrack: RemoteVideoTrack | null = null;
let livekitFilmAudioTrack: RemoteAudioTrack | null = null;
let livekitScreenActive = false;
let viewerSync: WebRtcSyncState | null = null;
let viewerSyncAt = 0;
let viewerSeeking = false;
let roomOpening = false;

let oncamSession: OncamSession | null = null;

/* -------------------------------------------------------------------------- */
/*                            Reaksi / prank FX                              */
/* -------------------------------------------------------------------------- */

const PRANK_COOLDOWN_MS = 12_000;
const EFFECT_TTL_MS = 3_000;
const EFFECT_MAX_AGE_MS = 5_000;

let effectsUnsubscribe: (() => void) | null = null;
let effectTimers: number[] = [];
const seenEffectIds = new Set<string>();
let lastEffectTimestamp = 0;
let prankCooldownUntil = 0;
let cooldownTimer: number | undefined;
let audioContext: AudioContext | null = null;
let fullscreenRedirecting = false;

let donationSettings: DonationSettings = { ...DEFAULT_DONATION };

/* -------------------------------------------------------------------------- */
/*                                   Helpers                                  */
/* -------------------------------------------------------------------------- */

function markRemoteAction(): void {
  isRemoteAction = true;
  window.clearTimeout(remoteFlagTimer);
  remoteFlagTimer = window.setTimeout(() => {
    isRemoteAction = false;
  }, REMOTE_FLAG_TIMEOUT_MS);
}

function currentNickname(): string {
  return nickname || 'Tamu';
}

function updateUrl(roomId: string | null): void {
  const url = new URL(window.location.href);
  if (roomId) url.searchParams.set('room', roomId);
  else url.searchParams.delete('room');
  window.history.replaceState({}, '', url);
}

function setButtonsDisabled(disabled: boolean): void {
  createButton.disabled = disabled;
  createSubmit.disabled = disabled;
  joinButton.disabled = disabled;
}

function readNickname(
  input: HTMLInputElement = nicknameInput,
  errorEl: HTMLElement = nicknameError,
): string {
  const value = input.value.trim().replace(/\s+/g, ' ').slice(0, 24);
  if (value.length < 2) {
    errorEl.classList.remove('hidden');
    errorEl.textContent = value.length === 0 ? 'Nama panggilan wajib diisi dulu.' : 'Nama panggilan minimal 2 karakter.';
    input.focus();
    return '';
  }

  errorEl.classList.add('hidden');
  nickname = value;
  localStorage.setItem(NICKNAME_KEY, value);
  nicknameInput.value = value;
  joinNicknameInput.value = value;
  updateOncamNameLabels();
  return value;
}

function togglePresenceDot(online: boolean): void {
  presenceDot.classList.toggle('is-online', online);
  presenceDot.classList.toggle('is-offline', !online);
}

function scrollChatToBottom(): void {
  requestAnimationFrame(() => {
    messagesList.scrollTop = messagesList.scrollHeight;
  });
}

/* -------------------------------------------------------------------------- */
/*                                    Chat                                    */
/* -------------------------------------------------------------------------- */

function formatClock(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildMessageElement(message: ChatMessage): HTMLElement {
  const wrapper = document.createElement('article');
  wrapper.className = 'chat-message';
  wrapper.dataset.messageId = message.id;

  if (message.type === 'system') {
    wrapper.classList.add('flex', 'justify-center');
    const text = document.createElement('p');
    text.className = 'chat-system';
    text.textContent = message.text;
    wrapper.append(text);
    return wrapper;
  }

  const mine = message.sender === nickname;
  wrapper.classList.add('flex', 'flex-col', 'gap-1', mine ? 'items-end' : 'items-start');

  const meta = document.createElement('div');
  meta.className = 'chat-meta';
  meta.textContent = `${message.sender} • ${formatClock(message.timestamp)}`;

  const bubble = document.createElement('p');
  bubble.className = mine ? 'chat-bubble mine' : 'chat-bubble theirs';

  // Hanya teks â€” tidak ada innerHTML agar aman dari injeksi.
  bubble.textContent = message.text;

  wrapper.append(meta, bubble);
  return wrapper;
}

function renderMessages(messages: ChatMessage[]): void {
  const animate = chatInitialized;
  let added = false;

  for (const message of messages) {
    if (renderedMessageIds.has(message.id)) continue;
    renderedMessageIds.add(message.id);

    const element = buildMessageElement(message);
    messagesList.append(element);
    if (animate) animateChatMessage(element);
    added = true;
  }

  chatInitialized = true;
  chatCount.textContent = String(renderedMessageIds.size);
  chatEmpty.classList.toggle('hidden', renderedMessageIds.size > 0);
  if (added) scrollChatToBottom();
}

function clearChat(): void {
  messagesList.querySelectorAll<HTMLElement>('.chat-message').forEach((node) => node.remove());
  renderedMessageIds.clear();
  chatInitialized = false;
  chatCount.textContent = '0';
  chatEmpty.classList.remove('hidden');
  chatInput.value = '';
}

/* -------------------------------------------------------------------------- */
/*                              Presence & Meta                               */
/* -------------------------------------------------------------------------- */

function renderPresence(presence: Record<string, Presence>): void {
  const onlinePartner = Object.entries(presence).find(
    ([id, person]) => id !== userId && person.online,
  );
  const partnerName = onlinePartner?.[1].name?.trim() || '';

  remoteDisplayName = partnerName;
  togglePresenceDot(Boolean(partnerName));
  presenceLabel.textContent = partnerName ? `${partnerName} online` : 'Menunggu pasangan...';
  pulseElement(presenceIndicator);
  updateOncamNameLabels();
}

function handleRoomMeta(meta: RoomMeta | null): void {
  if (!meta) return;
  // Viewer selalu menerima video lewat WebRTC, bukan dari meta.videoUrl.
  if (activeRole !== 'host') return;

  if (!metaInitialized) {
    metaInitialized = true;
    if (meta.videoUrl) {
      lastAppliedVideoUrl = meta.videoUrl;
      video.src = meta.videoUrl;
      video.load();
    }
    return;
  }

  if (meta.videoUrl === lastAppliedVideoUrl) return;

  if (meta.videoUrl) {
    lastAppliedVideoUrl = meta.videoUrl;
    video.src = meta.videoUrl;
    video.load();
    showToast('Pasanganmu mengganti sumber video.', 'info');
    if (hasInteracted) {
      void video.play().catch(() => showOverlay(readyOverlay));
    }
  } else {
    // Pasangan beralih ke file lokal â€” biarkan sumber lokal kita apa adanya.
    lastAppliedVideoUrl = null;
  }
}

/* -------------------------------------------------------------------------- */
/*                                Video Sync                                  */
/* -------------------------------------------------------------------------- */

function publishState(roomId: string): void {
  if (isRemoteAction) return;

  const state: VideoState = {
    isPlaying: !video.paused,
    currentTime: video.currentTime,
    updatedAt: Date.now(),
    updatedBy: userId,
  };

  void publishVideoState(roomId, state).catch((error: unknown) => {
    console.error('[Sync] Gagal mengirim status video:', error);
  });

  rtcSession?.sendSync({
    currentTime: state.currentTime,
    duration: Number.isFinite(video.duration) ? video.duration : 0,
    isPlaying: state.isPlaying,
  });
}

function announcePlayback(roomId: string, isPlaying: boolean): void {
  void roomId;
  const verb = isPlaying ? 'memutar' : 'menjeda';
  const message = `${currentNickname()} ${verb} film`;
  // Tampilkan sebagai status ringan (toast) agar riwayat chat tidak penuh log play/pause.
  showToast(message, 'info');
}

function applyRemoteState(state: VideoState | null): void {
  if (!state || state.updatedBy === userId) return;

  // Metadata belum siap (belum ada file/URL): simpan dan terapkan setelah load.
  if (video.readyState < 1) {
    pendingRemoteState = state;
    return;
  }

  const remoteIsPlaying = Boolean(state.isPlaying);
  const elapsed = remoteIsPlaying ? Math.max(0, (Date.now() - state.updatedAt) / 1000) : 0;
  const expectedTime = state.currentTime + elapsed;
  const stateChanged = remoteIsPlaying !== !video.paused;

  if (stateChanged) {
    markRemoteAction();
    if (remoteIsPlaying) {
      void video.play().catch(() => {
        showOverlay(readyOverlay);
        showToast('Klik "Siap Nonton" agar video bisa diputar.', 'info');
      });
    } else {
      video.pause();
    }

    const actor = partnerName ?? 'Pasanganmu';
    showToast(`${actor} ${remoteIsPlaying ? 'memutar' : 'mem-pause'} film`, 'info');
  }

  if (Number.isFinite(expectedTime)) {
    const duration = Number.isFinite(video.duration) ? video.duration : expectedTime;
    const target = Math.min(Math.max(0, expectedTime), Math.max(0, duration));

    if (Math.abs(video.currentTime - target) > SEEK_TOLERANCE_SECONDS) {
      markRemoteAction();
      video.currentTime = target;
    }
  }
}

function startVideoSync(roomId: string): () => void {
  const unsubscribe = subscribeVideoState(roomId, (state) => {
    applyRemoteState(state);
  });

  const onPlay = (): void => {
    publishState(roomId);
    announcePlayback(roomId, true);
  };

  const onPause = (): void => {
    publishState(roomId);
    announcePlayback(roomId, false);
  };

  const onSeeked = (): void => {
    if (isRemoteAction) return;
    publishState(roomId);
  };

  const onLoadedMetadata = (): void => {
    if (!pendingRemoteState) return;
    const state = pendingRemoteState;
    pendingRemoteState = null;
    applyRemoteState(state);
  };

  const onEnded = (): void => {
    publishState(roomId);
  };

  video.addEventListener('play', onPlay);
  video.addEventListener('pause', onPause);
  video.addEventListener('seeked', onSeeked);
  video.addEventListener('loadedmetadata', onLoadedMetadata);
  video.addEventListener('ended', onEnded);

  return () => {
    unsubscribe();
    window.clearTimeout(remoteFlagTimer);
    video.removeEventListener('play', onPlay);
    video.removeEventListener('pause', onPause);
    video.removeEventListener('seeked', onSeeked);
    video.removeEventListener('loadedmetadata', onLoadedMetadata);
    video.removeEventListener('ended', onEnded);
  };
}

/* -------------------------------------------------------------------------- */
/*                             WebRTC / Role UI                               */
/* -------------------------------------------------------------------------- */

type CaptureCapableVideo = HTMLVideoElement & {
  captureStream?: () => MediaStream;
  mozCaptureStream?: () => MediaStream;
};

let lastRtcStatus: WebRtcStatus = 'idle';
let captureWarningShown = false;

function updateViewerIcons(isPlaying: boolean): void {
  document.getElementById('viewer-play-icon')?.classList.toggle('hidden', isPlaying);
  document.getElementById('viewer-pause-icon')?.classList.toggle('hidden', !isPlaying);
}

function updateMuteIcons(): void {
  document.getElementById('viewer-volume-on-icon')?.classList.toggle('hidden', video.muted);
  document.getElementById('viewer-volume-off-icon')?.classList.toggle('hidden', !video.muted);
}

function configureRoleUi(role: WebRtcRole): void {
  const isHost = role === 'host';

  hostSourceTools.classList.toggle('hidden', !isHost);
  hostSourceTools.classList.toggle('flex', isHost);
  viewerBar.classList.toggle('hidden', isHost);
  viewerBar.classList.toggle('flex', !isHost);

  hostNote.classList.add('hidden');
  hostNote.classList.toggle('lg:flex', isHost);

  // Opsi cepat di layar kosong hanya untuk host (pilih file / tempel link).
  readyQuick.classList.toggle('hidden', !isHost);

  video.controls = isHost;
  video.muted = false;

  if (isHost) {
    readyTitle.textContent = 'Siap Nonton?';
    readyDescription.textContent =
      'Klik tombol di bawah untuk mengaktifkan audio & video, lalu muat file film yang akan di-stream ke viewer.';
    readyButton.textContent = 'Mulai & Muat Film';
  } else {
    readyTitle.textContent = 'Menunggu tayangan host';
    readyDescription.textContent =
      'Kamu tidak perlu memilih file. Begitu host memuat film, tayangannya akan langsung muncul di sini.';
    readyButton.textContent = 'Klik untuk Menonton';
    viewerStatus.textContent = 'Menunggu host memuat film...';
    viewerCurrentTime.textContent = '00:00:00';
    viewerDuration.textContent = '00:00:00';
    viewerSeekInput.value = '0';
    updateViewerIcons(false);
  }

  updateMuteIcons();

  // Panel video call tampil di room untuk kedua peran, tanpa menutupi pemutar.
  oncamPanel.classList.remove('hidden');
  resetOncamUi();
}

function handleRtcStatus(status: WebRtcStatus, detail?: string): void {
  const changed = status !== lastRtcStatus;
  lastRtcStatus = status;

  if (activeRole === 'viewer') {
    const labels: Record<WebRtcStatus, string> = {
      idle: 'Menyiapkan koneksi...',
      waiting: 'Menunggu host memuat film...',
      connecting: 'Menghubungkan jaringan...',
      connected: 'Terhubung',
      reconnecting: 'Koneksi terputus, mencoba lagi...',
      failed: 'Gagal menembus jaringan (NAT ketat). Coba mode Link/URL Video.',
      unsupported: 'Browser tidak mendukung WebRTC.',
    };
    viewerStatus.textContent = detail ?? labels[status];

    if (changed && status === 'connected') {
      showToast(detail?.includes('Relay') || detail?.includes('P2P') ? detail : 'Tayangan host tersambung!', 'success');
    }
    if (changed && status === 'failed') {
      showToast(detail ?? 'Gagal menembus jaringan (NAT ketat). Coba mode Link/URL Video.', 'error');
    }
    return;
  }

  if (changed && status === 'connected') {
    showToast('Viewer tersambung ke stream kamu.', 'success');
  }
  if (changed && status === 'failed') {
    showToast(detail ?? 'Koneksi WebRTC gagal.', 'error');
  }
}

function attachRemoteStream(stream: MediaStream): void {
  if (activeRole !== 'viewer') return;
  // Stream film dari LiveKit lebih diprioritaskan (menembus CGNAT).
  if (livekitScreenActive) return;

  remoteStream = stream;
  attachFilmStream(stream);
}

/** Pasang stream film (P2P atau LiveKit) ke player utama viewer. */
function attachFilmStream(stream: MediaStream): void {
  if (activeRole !== 'viewer') return;
  video.srcObject = stream;
  video.controls = false;
  hideVideoError();

  readyTitle.textContent = 'Tayangan tersambung!';
  readyDescription.textContent =
    'Klik tombol di bawah untuk mulai menonton. Kontrol play/pause/seek akan diteruskan ke host.';
  readyButton.textContent = 'Mulai Menonton';
  viewerStatus.textContent = 'Live dari host';

  if (hasInteracted) {
    void video.play().catch(() => showOverlay(readyOverlay));
  } else {
    showOverlay(readyOverlay);
  }
}

/** Gabungkan track film LiveKit (video+audio) dan pasang ke player. */
function refreshLivekitFilmStream(): void {
  if (activeRole !== 'viewer') return;

  const tracks = [
    livekitFilmVideoTrack?.mediaStreamTrack,
    livekitFilmAudioTrack?.mediaStreamTrack,
  ].filter((track): track is MediaStreamTrack => Boolean(track));

  livekitScreenActive = tracks.length > 0;
  if (!livekitScreenActive) {
    // Film LiveKit berhenti: kembali ke stream P2P bila masih ada.
    if (remoteStream) {
      attachFilmStream(remoteStream);
    } else {
      video.srcObject = null;
    }
    return;
  }

  attachFilmStream(new MediaStream(tracks));
}

function applyViewerSubtitle(subtitle: SubtitlePayload | null): void {
  if (activeRole !== 'viewer') return;

  clearSubtitleTracks();
  revokeSubtitleUrl();

  if (!subtitle) return;

  subtitleObjectUrl = URL.createObjectURL(new Blob([subtitle.vtt], { type: 'text/vtt' }));
  const track = document.createElement('track');
  track.kind = 'subtitles';
  track.label = subtitle.label;
  track.srclang = 'id';
  track.src = subtitleObjectUrl;
  track.default = true;
  video.append(track);

  if (track.track) track.track.mode = 'showing';
  showToast(`Subtitle dari host aktif: ${subtitle.label}`, 'info');
}

function renderViewerTimeline(): void {
  if (activeRole !== 'viewer' || !viewerSync) return;

  const duration = Math.max(0, viewerSync.duration);
  const elapsed = viewerSync.isPlaying ? (performance.now() - viewerSyncAt) / 1000 : 0;
  const current = duration > 0 ? Math.min(viewerSync.currentTime + elapsed, duration) : viewerSync.currentTime + elapsed;

  if (!viewerSeeking) {
    viewerCurrentTime.textContent = formatTime(current);
    if (duration > 0) {
      viewerSeekInput.value = String(Math.round((current / duration) * 1000));
    }
  }

  viewerDuration.textContent = formatTime(duration);
  updateViewerIcons(viewerSync.isPlaying);
}

function handleViewerControl(action: ViewerControlAction, time?: number): void {
  if (activeRole !== 'host') return;

  if (action === 'play') {
    void video.play().catch(() => {
      showToast('Host perlu klik "Siap Nonton" agar video bisa diputar.', 'info');
    });
    return;
  }

  if (action === 'pause') {
    video.pause();
    return;
  }

  if (action === 'seek' && typeof time === 'number' && Number.isFinite(time)) {
    const max = Number.isFinite(video.duration) ? video.duration : time;
    video.currentTime = Math.min(Math.max(0, time), Math.max(0, max));
  }
}

function toggleViewerPlayback(): void {
  if (activeRole !== 'viewer' || !rtcSession) return;

  const isPlaying = viewerSync?.isPlaying ?? false;
  const sent = rtcSession.sendControl(isPlaying ? 'pause' : 'play');

  if (!sent) {
    showToast('Belum terhubung ke host. Tunggu sebentar, ya.', 'error');
    return;
  }

  if (!isPlaying) {
    hasInteracted = true;
    void hideOverlay(readyOverlay);
    void video.play().catch(() => {
      showToast('Klik sekali lagi untuk mengaktifkan audio.', 'info');
    });
  }
}

function ensureHostCapture(): void {
  if (activeRole !== 'host' || !rtcSession || !video.src) return;

  const element = video as CaptureCapableVideo;
  const capture = element.captureStream ?? element.mozCaptureStream;

  if (typeof capture !== 'function') {
    if (!captureWarningShown) {
      captureWarningShown = true;
      showToast(
        'Browser host tidak mendukung captureStream. Gunakan Chrome/Edge desktop sebagai host.',
        'error',
      );
    }
    return;
  }

  try {
    if (!hostCaptureStream || hostCaptureStream.getTracks().every((track) => track.readyState === 'ended')) {
      hostCaptureStream = capture.call(video);
    }
    rtcSession.setHostStream(hostCaptureStream);
    // Paralel via LiveKit: menembus CGNAT untuk viewer jauh (data seluler).
    void oncamSession?.publishScreenStream(hostCaptureStream);
  } catch (error) {
    console.error('[WebRTC] Gagal captureStream:', error);
    showToast('Gagal mengambil stream video dari player.', 'error');
  }
}

/* -------------------------------------------------------------------------- */
/*                               Media Loading                                */
/* -------------------------------------------------------------------------- */

function revokeLocalObjectUrl(): void {
  if (localObjectUrl) {
    URL.revokeObjectURL(localObjectUrl);
    localObjectUrl = null;
  }
}

function revokeSubtitleUrl(): void {
  if (subtitleObjectUrl) {
    URL.revokeObjectURL(subtitleObjectUrl);
    subtitleObjectUrl = null;
  }
}

function clearSubtitleTracks(): void {
  video.querySelectorAll('track').forEach((track) => track.remove());
}

function hideVideoError(): void {
  videoError.classList.add('hidden');
  videoError.classList.remove('flex');
  videoErrorText.textContent = '';
}

function showVideoError(message: string): void {
  videoErrorText.textContent = message;
  videoError.classList.remove('hidden');
  videoError.classList.add('flex');
}

function describeMediaError(error: MediaError | null): string {
  if (!error) return 'Video gagal diputar tanpa detail error.';

  switch (error.code) {
    case MediaError.MEDIA_ERR_ABORTED:
      return 'Pemutaran video dibatalkan.';
    case MediaError.MEDIA_ERR_NETWORK:
      return 'Video gagal diunduh. Periksa koneksi ke sumber video (server film/LAN).';
    case MediaError.MEDIA_ERR_DECODE:
      return 'Video rusak atau codec tidak didukung browser. Coba file MP4 (H.264/AAC).';
    case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
      return 'Format video tidak didukung HP ini. MKV/HEVC sering gagal â€” gunakan MP4 H.264.';
    default:
      return `Video gagal diputar (kode ${error.code}).`;
  }
}

function loadLocalVideo(file: File): void {
  revokeLocalObjectUrl();
  localObjectUrl = URL.createObjectURL(file);

  video.src = localObjectUrl;
  video.load();
  lastAppliedVideoUrl = null;

  hasInteracted = true;
  void hideOverlay(readyOverlay);

  if (activeRoomId) {
    const roomId = activeRoomId;
    void updateVideoUrl(roomId, null).catch((error: unknown) => {
      console.error('[Meta] Gagal mengosongkan videoUrl:', error);
    });
    void sendMessage(
      roomId,
      currentNickname(),
      `${currentNickname()} memuat film: ${file.name}. Stream dikirim ke viewer via WebRTC.`,
      'system',
    ).catch((error: unknown) => {
      console.error('[Chat] Gagal mengirim system event:', error);
    });
    publishState(roomId);
  }

  showToast(`File "${file.name}" dimuat. Tekan play saat siap.`, 'success');
}

function loadRemoteVideoUrl(rawUrl: string): void {
  const value = normalizeStreamUrl(rawUrl);
  if (!value) {
    showToast(
      'Gunakan direct link video (.mp4/.webm) atau link file Google Drive. YouTube tidak didukung.',
      'error',
    );
    return;
  }

  revokeLocalObjectUrl();
  video.src = value;
  video.load();
  lastAppliedVideoUrl = value;

  if (activeRoomId) {
    const roomId = activeRoomId;
    void updateVideoUrl(roomId, value).catch((error: unknown) => {
      console.error('[Meta] Gagal menyimpan videoUrl:', error);
    });
    void sendMessage(
      roomId,
      currentNickname(),
      `${currentNickname()} mengganti sumber video.`,
      'system',
    ).catch((error: unknown) => {
      console.error('[Chat] Gagal mengirim system event:', error);
    });
  }

  urlInput.value = '';
  showToast('Direct link video dimuat.', 'success');
}

async function loadSubtitle(file: File): Promise<void> {
  try {
    const source = await readTextFile(file);
    const vtt = toVtt(source);

    const label = file.name.replace(/\.[^.]+$/, '');
    revokeSubtitleUrl();
    subtitleObjectUrl = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));

    clearSubtitleTracks();
    const track = document.createElement('track');
    track.kind = 'subtitles';
    track.label = label;
    track.srclang = 'id';
    track.src = subtitleObjectUrl;
    track.default = true;
    video.append(track);

    if (track.track) track.track.mode = 'showing';

    // Kirim teks subtitle ke viewer lewat DataChannel (bukan direkam ke video).
    rtcSession?.sendSubtitle({ vtt, label });

    showToast(`Subtitle "${file.name}" aktif.`, 'success');
  } catch (error) {
    console.error('[Subtitle] Gagal memuat subtitle:', error);
    showToast('Subtitle gagal dimuat. Pastikan format .srt atau .vtt.', 'error');
  }
}

function resetPlayer(): void {
  video.pause();
  video.srcObject = null;
  video.removeAttribute('src');
  video.load();
  video.controls = true;
  video.muted = false;

  clearSubtitleTracks();
  revokeLocalObjectUrl();
  revokeSubtitleUrl();

  void oncamSession?.unpublishScreenStream();
  livekitFilmVideoTrack = null;
  livekitFilmAudioTrack = null;
  livekitScreenActive = false;

  if (hostCaptureStream) {
    hostCaptureStream.getTracks().forEach((track) => track.stop());
    hostCaptureStream = null;
  }
  remoteStream = null;
  viewerSync = null;
  viewerSeeking = false;
  lastRtcStatus = 'idle';
  captureWarningShown = false;

  lastAppliedVideoUrl = null;
  metaInitialized = false;
  isRemoteAction = false;
  pendingRemoteState = null;
  window.clearTimeout(remoteFlagTimer);
  hasInteracted = false;
  urlInput.value = '';
  hideVideoError();
  updateViewerIcons(false);

  showOverlay(readyOverlay);
}

/* -------------------------------------------------------------------------- */
/*                            Donasi / QR DANA                               */
/* -------------------------------------------------------------------------- */

/* -------------------------------------------------------------------------- */
/*                               Oncam (VC) UI                                */
/* -------------------------------------------------------------------------- */

const ONCAM_STATUS_LABEL: Record<OncamStatus, string> = {
  idle: 'Belum mulai',
  requesting: 'Menyiapkan kameraâ€¦',
  waiting: 'Menunggu lawan bicara',
  connecting: 'Menghubungkanâ€¦',
  connected: 'Terhubung',
  reconnecting: 'Mencoba menghubungkanâ€¦',
  failed: 'Gagal terhubung',
};

function setOncamStatus(status: OncamStatus, detail?: string): void {
  oncamStatus.textContent = detail ?? ONCAM_STATUS_LABEL[status];

  const dotColor =
    status === 'connected'
      ? 'bg-leaf'
      : status === 'failed'
        ? 'bg-coral'
        : status === 'waiting'
          ? 'bg-gold'
          : 'bg-sky-deep';
  oncamDot.className = `h-2 w-2 shrink-0 rounded-full ${dotColor}`;

  const active = status !== 'idle' && status !== 'failed';
  oncamStartBtn.disabled = active;
  oncamMicBtn.disabled = !active;
  oncamMicDeviceBtn.disabled = !active;
  oncamCamBtn.disabled = !active;
  oncamHangupBtn.disabled = !active;
  if (!active) oncamMicDeviceMenu.classList.add('hidden');
}

let micMeterContext: AudioContext | null = null;
let micMeterAnalyser: AnalyserNode | null = null;
let micMeterSource: MediaStreamAudioSourceNode | null = null;
let micMeterRaf = 0;

function stopMicMeter(): void {
  if (micMeterRaf) {
    window.cancelAnimationFrame(micMeterRaf);
    micMeterRaf = 0;
  }
  if (micMeterSource) {
    try {
      micMeterSource.disconnect();
    } catch {
      /* ignore */
    }
    micMeterSource = null;
  }
  micMeterAnalyser = null;
  const bar = document.getElementById('oncam-mic-level') as HTMLElement | null;
  if (bar) bar.style.width = '0%';
}

function startMicMeter(stream: MediaStream): void {
  stopMicMeter();
  const track = stream.getAudioTracks()[0];
  if (!track) return;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    micMeterContext = micMeterContext ?? new AudioCtx();
    if (micMeterContext.state === 'suspended') void micMeterContext.resume();

    micMeterSource = micMeterContext.createMediaStreamSource(new MediaStream([track]));
    micMeterAnalyser = micMeterContext.createAnalyser();
    micMeterAnalyser.fftSize = 256;
    micMeterAnalyser.smoothingTimeConstant = 0.8;
    micMeterSource.connect(micMeterAnalyser);

    const data = new Uint8Array(micMeterAnalyser.frequencyBinCount);
    const tick = (): void => {
      if (!micMeterAnalyser) return;
      micMeterAnalyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / data.length);
      const level = Math.min(100, Math.round(rms * 220));
      const bar = document.getElementById('oncam-mic-level') as HTMLElement | null;
      if (bar) bar.style.width = `${level}%`;
      micMeterRaf = window.requestAnimationFrame(tick);
    };
    tick();
  } catch (error) {
    console.warn('[Oncam] Mic meter gagal:', error);
  }
}

function attachOncamStream(video: HTMLVideoElement, stream: MediaStream, muted: boolean): void {
  video.muted = muted;
  video.autoplay = true;
  video.playsInline = true;
  if (video.srcObject !== stream) {
    video.srcObject = stream;
  }
  const play = (): void => {
    void video.play().catch(() => {
      // Autoplay bisa diblokir; user bisa klik video jika perlu.
    });
  };
  play();
  // Jika track audio/video datang belakangan, pastikan play dipicu ulang.
  stream.onaddtrack = () => {
    if (!muted) video.muted = false;
    play();
  };
}

let remoteDisplayName = '';

function updateOncamNameLabels(): void {
  const localName = currentNickname().trim() || 'Kamu';
  oncamLocalLabel.textContent = localName;
  oncamLocalLabel.title = localName;

  const remoteName = remoteDisplayName.trim() || 'Menunggu...';
  oncamRemoteLabel.textContent = remoteName;
  oncamRemoteLabel.title = remoteName;
}

function showOncamAudioUnlock(show: boolean): void {
  oncamAudioUnlock.classList.toggle('hidden', !show);
  oncamAudioUnlock.classList.toggle('flex', show);
}

async function playRemoteOncamAudio(): Promise<void> {
  oncamRemoteAudio.muted = false;
  oncamRemoteAudio.volume = 1;
  try {
    await oncamRemoteAudio.play();
    showOncamAudioUnlock(false);
    console.log('[VC Audio] remote audio playing');
  } catch (error) {
    console.warn('[VC Audio] remote audio play blocked:', error);
    showOncamAudioUnlock(true);
  }
}

function resetOncamUi(): void {
  stopMicMeter();
  oncamLocalVideo.srcObject = null;
  oncamRemoteVideo.srcObject = null;
  oncamRemoteAudio.srcObject = null;
  showOncamAudioUnlock(false);
  // Query saat pakai: createIcons mengganti <i> dengan <svg>, jadi ref lama bisa usang.
  document.getElementById('oncam-mic-on')?.classList.remove('hidden');
  document.getElementById('oncam-mic-off')?.classList.add('hidden');
  document.getElementById('oncam-cam-on')?.classList.remove('hidden');
  document.getElementById('oncam-cam-off')?.classList.add('hidden');
  setOncamStatus('idle');
}

function setupOncam(roomId: string, displayName: string): OncamSession {
  oncamSession = createOncamSession(roomId, displayName, {
    onStatus: (status, detail) => setOncamStatus(status, detail),
    onError: (message) => showToast(message, 'error'),
    onLocalStream: (stream) => {
      attachOncamStream(oncamLocalVideo, stream, true);
      startMicMeter(stream);
    },
    onRemoteVideoTrack: (track) => {
      track.attach(oncamRemoteVideo);
      oncamRemoteVideo.muted = false;
      void oncamRemoteVideo.play().catch(() => {
        // Autoplay bisa diblokir; user bisa klik video jika perlu.
      });
    },
    onRemoteAudioTrack: (track) => {
      console.log('[VC Audio] remote audio track received', {
        id: track.mediaStreamTrack.id,
        enabled: track.mediaStreamTrack.enabled,
        muted: track.isMuted,
        readyState: track.mediaStreamTrack.readyState,
      });
      // Pasang audio remote ke elemen <audio> terpisah (lebih andal daripada hanya <video>).
      oncamRemoteAudio.muted = false;
      oncamRemoteAudio.volume = 1;
      oncamRemoteAudio.autoplay = true;
      oncamRemoteAudio.setAttribute('playsinline', '');
      const stream = new MediaStream([track.mediaStreamTrack]);
      if (oncamRemoteAudio.srcObject !== stream) {
        oncamRemoteAudio.srcObject = stream;
      }
      void playRemoteOncamAudio();
    },
    onRemoteTrackCleared: (kind) => {
      if (kind === 'video') {
        oncamRemoteVideo.srcObject = null;
      } else {
        oncamRemoteAudio.srcObject = null;
      }
    },
    onRemoteScreenVideoTrack: (track) => {
      livekitFilmVideoTrack = track;
      refreshLivekitFilmStream();
    },
    onRemoteScreenAudioTrack: (track) => {
      livekitFilmAudioTrack = track;
      refreshLivekitFilmStream();
    },
    onRemoteScreenTrackCleared: (kind) => {
      if (kind === 'video') {
        livekitFilmVideoTrack = null;
      } else {
        livekitFilmAudioTrack = null;
      }
      refreshLivekitFilmStream();
    },
  });
  // Film host yang sudah ter-capture sebelum VC mulai ikut diterbitkan.
  if (hostCaptureStream) {
    void oncamSession.publishScreenStream(hostCaptureStream);
  }
  return oncamSession;
}

async function beginOncam(): Promise<void> {
  if (oncamSession?.isActive()) return;
  if (oncamSession) {
    await oncamSession.hangup();
    oncamSession = null;
  }
  if (!activeRoomId) return;

  oncamPanel.classList.remove('hidden');
  const session = setupOncam(activeRoomId, currentNickname());
  await session.start();
}

/* -------------------------------------------------------------------------- */
/*                         Live reaction & prank FX                           */
/* -------------------------------------------------------------------------- */

const EFFECT_EMOJI: Record<EffectType, string> = {
  heart: 'â¤ï¸',
  laugh: 'ðŸ˜‚',
  scared: 'ðŸ˜±',
  hide: 'ðŸ™ˆ',
  fire: 'ðŸ”¥',
  jumpscare: 'ðŸ‘»',
  blackout: 'âš¡',
};

function scheduleClear(fn: () => void, delay: number): void {
  const timer = window.setTimeout(() => {
    effectTimers = effectTimers.filter((id) => id !== timer);
    try {
      fn();
    } catch (error) {
      console.error('[FX] Gagal membersihkan:', error);
    }
  }, delay);
  effectTimers.push(timer);
}

function spawnFloatingEmoji(type: EffectType): void {
  const emoji = document.createElement('span');
  emoji.className = 'fx-float';
  emoji.textContent = EFFECT_EMOJI[type];
  emoji.style.left = `${18 + Math.random() * 60}%`;
  effectLayer.append(emoji);
  scheduleClear(() => emoji.remove(), 2300);
}

function playStinger(): void {
  try {
    if (!audioContext) audioContext = new AudioContext();
    if (audioContext.state === 'suspended') void audioContext.resume();

    const now = audioContext.currentTime;

    const sweep = audioContext.createOscillator();
    const sweepGain = audioContext.createGain();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(220, now);
    sweep.frequency.exponentialRampToValueAtTime(45, now + 0.5);
    sweepGain.gain.setValueAtTime(0.0001, now);
    sweepGain.gain.exponentialRampToValueAtTime(0.45, now + 0.025);
    sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    sweep.connect(sweepGain).connect(audioContext.destination);
    sweep.start(now);
    sweep.stop(now + 0.6);

    const stab = audioContext.createOscillator();
    const stabGain = audioContext.createGain();
    stab.type = 'square';
    stab.frequency.setValueAtTime(880, now);
    stab.frequency.exponentialRampToValueAtTime(120, now + 0.25);
    stabGain.gain.setValueAtTime(0.0001, now);
    stabGain.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
    stabGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    stab.connect(stabGain).connect(audioContext.destination);
    stab.start(now);
    stab.stop(now + 0.32);
  } catch (error) {
    console.warn('[FX] Audio tidak tersedia:', error);
  }
}

function runJumpScare(): void {
  cinemaCanvas.classList.remove('fx-shake');
  void cinemaCanvas.offsetWidth;
  cinemaCanvas.classList.add('fx-shake');
  scheduleClear(() => cinemaCanvas.classList.remove('fx-shake'), 650);

  const ghost = document.createElement('span');
  ghost.className = 'fx-ghost';
  ghost.textContent = Math.random() > 0.5 ? 'ðŸ‘»' : 'ðŸ’€';
  effectLayer.append(ghost);
  scheduleClear(() => ghost.remove(), 1150);

  playStinger();
}

function runBlackout(): void {
  const flash = document.createElement('div');
  flash.className = 'fx-flash';
  effectLayer.append(flash);
  scheduleClear(() => flash.remove(), 1150);
}

function handleEffectEvent(effect: RoomEffect, roomId: string): void {
  if (seenEffectIds.has(effect.id)) return;
  if (effect.timestamp <= lastEffectTimestamp) return;
  if (Date.now() - effect.timestamp > EFFECT_MAX_AGE_MS) return;

  seenEffectIds.add(effect.id);
  lastEffectTimestamp = effect.timestamp;
  scheduleClear(() => seenEffectIds.delete(effect.id), EFFECT_MAX_AGE_MS);

  switch (effect.type) {
    case 'jumpscare':
      runJumpScare();
      break;
    case 'blackout':
      runBlackout();
      break;
    default:
      spawnFloatingEmoji(effect.type);
      break;
  }

  scheduleClear(() => {
    void removeEffect(roomId, effect.id).catch((error: unknown) => {
      console.error('[FX] Gagal menghapus event:', error);
    });
  }, EFFECT_TTL_MS);
}

async function sendEffect(type: EffectType): Promise<void> {
  if (!activeRoomId) return;
  const effect: RoomEffect = {
    id: createSessionId(),
    type,
    senderId: userId,
    timestamp: Date.now(),
  };

  try {
    await publishEffect(activeRoomId, effect);
  } catch (error) {
    console.error('[FX] Gagal mengirim efek:', error);
  }
}

function updateCooldownLabels(): void {
  const remaining = Math.max(0, prankCooldownUntil - Date.now());
  const seconds = Math.ceil(remaining / 1000);
  const label = seconds > 0 ? `${seconds}s` : '';

  for (const button of [fxJumpscareButton, fxBlackoutButton]) {
    button.disabled = seconds > 0;
    const labelEl = button.querySelector<HTMLElement>('[data-cooldown]');
    if (labelEl) labelEl.textContent = label;
  }

  if (remaining === 0 && cooldownTimer !== undefined) {
    window.clearInterval(cooldownTimer);
    cooldownTimer = undefined;
  }
}

function triggerPrank(type: 'jumpscare' | 'blackout'): void {
  if (Date.now() < prankCooldownUntil) return;
  prankCooldownUntil = Date.now() + PRANK_COOLDOWN_MS;
  updateCooldownLabels();
  if (cooldownTimer !== undefined) window.clearInterval(cooldownTimer);
  cooldownTimer = window.setInterval(updateCooldownLabels, 250);
  void sendEffect(type);
}

function resetEffects(): void {
  effectsUnsubscribe?.();
  effectsUnsubscribe = null;
  for (const timer of effectTimers) window.clearTimeout(timer);
  effectTimers = [];
  seenEffectIds.clear();
  lastEffectTimestamp = 0;

  if (cooldownTimer !== undefined) {
    window.clearInterval(cooldownTimer);
    cooldownTimer = undefined;
  }
  prankCooldownUntil = 0;
  updateCooldownLabels();

  effectLayer.replaceChildren();
  cinemaCanvas.classList.remove('fx-shake');
}

/* -------------------------------------------------------------------------- */
/*                             View & Navigation                              */
/* -------------------------------------------------------------------------- */

function showLanding(): void {
  mainNavbar.classList.add('hidden');
  landingView.classList.remove('hidden');
  appView.classList.add('hidden');
  roomView.classList.add('hidden');
  document.documentElement.scrollTop = 0;
}

function showApp(view: 'lobby' | 'room' = 'lobby'): void {
  if (view === 'room') {
    mainNavbar.classList.add('hidden');
    landingView.classList.add('hidden');
    appView.classList.remove('hidden');
    lobbyView.classList.add('hidden');
    roomView.classList.remove('hidden');
  } else {
    showLanding();
    openJoinModal();
  }
  document.documentElement.scrollTop = 0;
}

/* -------------------------------------------------------------------------- */
/*                                 Room Session                               */
/* -------------------------------------------------------------------------- */

async function startSession(
  roomId: string,
  displayName: string,
  role: WebRtcRole,
): Promise<void> {
  activeRole = role;
  metaInitialized = false;
  partnerName = null;
  presenceLabel.textContent = 'Menunggu pasanganâ€¦';
  togglePresenceDot(false);

  configureRoleUi(role);

  cleanups = [
    subscribeRoomMeta(roomId, handleRoomMeta),
    subscribePresence(roomId, renderPresence),
    subscribeMessages(roomId, renderMessages),
  ];

  if (role === 'host') {
    cleanups.push(startVideoSync(roomId));

    const syncTimer = window.setInterval(() => {
      if (!rtcSession || !video.src) return;
      rtcSession.sendSync({
        currentTime: video.currentTime,
        duration: Number.isFinite(video.duration) ? video.duration : 0,
        isPlaying: !video.paused && !video.ended,
      });
    }, 1000);
    cleanups.push(() => window.clearInterval(syncTimer));
  } else {
    const uiTimer = window.setInterval(renderViewerTimeline, 500);
    cleanups.push(() => window.clearInterval(uiTimer));
  }

  rtcSession = createWebRtcSession(roomId, role, userId, displayName, {
    onStatus: handleRtcStatus,
    onRemoteStream: attachRemoteStream,
    onSync: (state) => {
      viewerSync = state;
      viewerSyncAt = performance.now();
      renderViewerTimeline();
    },
    onSubtitle: applyViewerSubtitle,
    onControl: handleViewerControl,
  });
  rtcSession.start();

  resetOncamUi();
  oncamPanel.classList.remove('hidden');

  resetEffects();
  // Event lama (sebelum join) sengaja dilewati agar tidak diputar ulang.
  lastEffectTimestamp = Date.now();
  effectsUnsubscribe = subscribeEffects(roomId, (effects) => {
    for (const effect of Object.values(effects)) handleEffectEvent(effect, roomId);
  });

  if (role === 'host' && video.readyState >= 2) {
    ensureHostCapture();
  }

  try {
    leavePresence = await attachPresence(roomId, userId, displayName);
  } catch (error) {
    console.error('[Presence] Gagal masuk:', error);
    showToast('Status online gagal diperbarui, tapi room tetap bisa dipakai.', 'error');
  }

  void sendMessage(
    roomId,
    displayName,
    `${displayName} masuk ke room sebagai ${role === 'host' ? 'host' : 'viewer'}`,
    'system',
  ).catch((error: unknown) => {
    console.error('[Chat] Gagal mengirim pesan bergabung:', error);
  });
}

async function openRoom(rawCode: string, roleHint?: WebRtcRole): Promise<void> {
  if (!isFirebaseConfigured) {
    showToast('Firebase belum dikonfigurasi. Isi file .env terlebih dahulu.', 'error');
    return;
  }

  if (roomOpening || activeRoomId) return;

  const code = normalizeRoomCode(rawCode);
  if (code.length !== 6) {
    showToast('Kode room harus 6 karakter.', 'error');
    roomCodeInput.focus();
    return;
  }

  const displayName = nickname.length >= 2 ? nickname : readNickname();
  if (!displayName) return;

  roomOpening = true;
  setButtonsDisabled(true);
  try {
    if (!(await roomExists(code))) {
      showToast('Room tidak ditemukan. Periksa lagi kodenya.', 'error');
      return;
    }

    let role: WebRtcRole = roleHint ?? 'viewer';

    if (!roleHint) {
      const meta = await getRoomMeta(code);
      if (!meta) {
        showToast('Room tidak ditemukan. Periksa lagi kodenya.', 'error');
        return;
      }
      role =
        meta.hostId === userId || (!meta.hostId && meta.hostName === displayName)
          ? 'host'
          : 'viewer';
    }

    activeRoomId = code;
    roomCodeLabel.textContent = code;
    roomCodeInput.value = code;
    updateUrl(code);
    closeModals();

    showApp('room');
    // Animasi tidak boleh menahan inisialisasi sesi (tab background bisa throttle rAF).
    void transitionToRoom(lobbyView, roomView).catch((error: unknown) => {
      console.error('[Room] Transisi gagal:', error);
    });
    await startSession(code, displayName, role);

    showToast(
      role === 'host'
        ? `Room ${code} siap. Muat film dan bagikan link ke viewer.`
        : `Bergabung sebagai viewer. Menunggu host memuat filmâ€¦`,
      'success',
    );
  } catch (error) {
    console.error('[Room] Gagal masuk:', error);
    activeRoomId = null;
    activeRole = null;
    updateUrl(null);
    showToast('Gagal masuk room. Periksa koneksi dan konfigurasi Firebase.', 'error');

    showLanding();
  } finally {
    roomOpening = false;
    setButtonsDisabled(false);
  }
}

async function leaveRoom(): Promise<void> {
  const roomId = activeRoomId;
  activeRoomId = null;

  cleanups.forEach((cleanup) => {
    try {
      cleanup();
    } catch (error) {
      console.error('[Room] Cleanup gagal:', error);
    }
  });
  cleanups = [];

  if (leavePresence) {
    await leavePresence();
    leavePresence = null;
  }

  if (rtcSession) {
    await rtcSession.destroy();
    rtcSession = null;
  }

  if (oncamSession) {
    await oncamSession.hangup();
    oncamSession = null;
  }
  oncamPanel.classList.add('hidden');
  resetOncamUi();

  if (roomId) {
    try {
      await clearEffects(roomId);
    } catch (error) {
      console.error('[FX] Gagal membersihkan efek room:', error);
    }
  }
  resetEffects();

  if (roomId) {
    try {
      await sendMessage(roomId, currentNickname(), `${currentNickname()} keluar dari room`, 'system');
    } catch (error) {
      console.error('[Chat] Gagal mengirim pesan keluar:', error);
    }
  }

  resetPlayer();
  clearChat();
  partnerName = null;
  activeRole = null;
  updateUrl(null);
  roomCodeInput.value = '';

  showLanding();
}

/* -------------------------------------------------------------------------- */
/*                              Event Listeners                               */
/* -------------------------------------------------------------------------- */

function openCreateModal(): void {
  joinModal.classList.add('hidden');
  joinModal.classList.remove('flex');
  createModal.classList.remove('hidden');
  createModal.classList.add('flex');
  document.documentElement.classList.add('overflow-hidden');
  window.setTimeout(() => nicknameInput.focus(), 50);
}

function openJoinModal(): void {
  createModal.classList.add('hidden');
  createModal.classList.remove('flex');
  joinPanel.classList.remove('hidden');
  joinModal.classList.remove('hidden');
  joinModal.classList.add('flex');
  document.documentElement.classList.add('overflow-hidden');
  window.setTimeout(() => {
    if (roomCodeInput.value) {
      roomCodeInput.focus();
    } else {
      joinNicknameInput.focus();
    }
  }, 50);
}

function closeModals(): void {
  createModal.classList.add('hidden');
  createModal.classList.remove('flex');
  joinModal.classList.add('hidden');
  joinModal.classList.remove('flex');
  document.documentElement.classList.remove('overflow-hidden');
}

createButton.addEventListener('click', () => openCreateModal());

createSubmit.addEventListener('click', () => {
  const displayName = readNickname();
  if (!displayName) return;

  setButtonsDisabled(true);
  void createRoom(displayName, userId)
    .then((code) => {
      nicknameInput.value = displayName;
      return openRoom(code, 'host');
    })
    .catch((error: unknown) => {
      console.error('[Room] Gagal membuat room:', error);
      showToast('Gagal membuat room. Coba lagi.', 'error');
    })
    .finally(() => setButtonsDisabled(false));
});

joinHeroButton.addEventListener('click', () => openJoinModal());

navJoinCode.addEventListener('click', () => openJoinModal());

createModalClose.addEventListener('click', () => closeModals());
joinModalClose.addEventListener('click', () => closeModals());
createModal.addEventListener('click', (event) => {
  if (event.target === createModal) closeModals();
});
joinModal.addEventListener('click', (event) => {
  if (event.target === joinModal) closeModals();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeModals();
});

const footerScrollTop = document.getElementById('footer-scroll-top');
const footerCreateRoom = document.getElementById('footer-create-room');
footerScrollTop?.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
});
footerCreateRoom?.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
  window.setTimeout(() => openCreateModal(), 250);
});

joinForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!readNickname(joinNicknameInput, joinNicknameError)) return;
  void openRoom(roomCodeInput.value);
});

roomCodeInput.addEventListener('input', () => {
  roomCodeInput.value = normalizeRoomCode(roomCodeInput.value);
});

nicknameInput.addEventListener('input', () => {
  if (nicknameInput.value.trim().length >= 2) {
    nicknameError.classList.add('hidden');
  }
});

joinNicknameInput.addEventListener('input', () => {
  if (joinNicknameInput.value.trim().length >= 2) {
    joinNicknameError.classList.add('hidden');
  }
});

roomCodeButton.addEventListener('click', () => {
  if (!activeRoomId) return;

  const link = `${window.location.origin}${window.location.pathname}?room=${activeRoomId}`;

  const fallbackCopy = (): void => {
    const textarea = document.createElement('textarea');
    textarea.value = link;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.append(textarea);
    textarea.select();
    document.execCommand('copy');
    textarea.remove();
    showToast('Link undangan disalin!', 'success');
  };

  if (navigator.clipboard?.writeText) {
    void navigator.clipboard
      .writeText(link)
      .then(() => showToast('Link undangan disalin!', 'success'))
      .catch(fallbackCopy);
  } else {
    fallbackCopy();
  }
});

leaveButton.addEventListener('click', () => {
  void leaveRoom();
});

readyButton.addEventListener('click', () => {
  if (activeRole === 'viewer' && !remoteStream) {
    showToast('Menunggu host memuat film. Tayangan akan muncul otomatis.', 'info');
    return;
  }

  // Host belum memuat film: overlay tetap terbuka agar opsi cepat tetap terlihat.
  if (activeRole !== 'viewer' && !video.src) {
    showToast('Muat file video atau tempel direct link dulu, ya.', 'info');
    return;
  }

  hasInteracted = true;
  void hideOverlay(readyOverlay);

  if (activeRole === 'viewer') {
    if (remoteStream) {
      void video.play().catch(() => {
        showOverlay(readyOverlay);
        showToast('Browser memblokir autoplay. Klik lagi untuk memulai.', 'error');
      });
    }
    return;
  }

  void video.play().catch(() => {
    showOverlay(readyOverlay);
    showToast('Browser memblokir autoplay. Klik lagi untuk memulai.', 'error');
  });
});

// Opsi cepat di layar kosong (host): pilih file lokal atau tempel link video.
readyPickFile.addEventListener('click', () => {
  videoFileInput.click();
});

readyLinkButton.addEventListener('click', () => {
  urlInput.focus();
  urlInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
});

video.addEventListener('error', () => {
  if (!video.currentSrc && !video.src) return;
  const message = describeMediaError(video.error);
  console.error('[Video] Gagal memutar:', video.error);
  showVideoError(message);
  showToast(message, 'error');
});

video.addEventListener('loadstart', hideVideoError);
video.addEventListener('loadeddata', hideVideoError);
video.addEventListener('loadeddata', ensureHostCapture);
video.addEventListener('play', ensureHostCapture);

video.addEventListener('click', () => {
  if (activeRole === 'viewer') toggleViewerPlayback();
});

viewerPlayButton.addEventListener('click', toggleViewerPlayback);

viewerSeekInput.addEventListener('pointerdown', () => {
  viewerSeeking = true;
});

viewerSeekInput.addEventListener('input', () => {
  if (!viewerSync || viewerSync.duration <= 0) return;
  const fraction = Number(viewerSeekInput.value) / 1000;
  viewerCurrentTime.textContent = formatTime(fraction * viewerSync.duration);
});

viewerSeekInput.addEventListener('change', () => {
  const duration = viewerSync?.duration ?? 0;
  const time = (Number(viewerSeekInput.value) / 1000) * duration;
  viewerSeeking = false;

  if (!rtcSession || duration <= 0) {
    showToast('Durasi film belum tersedia.', 'info');
    return;
  }

  if (!rtcSession.sendControl('seek', time)) {
    showToast('Belum terhubung ke host.', 'error');
  }
});

viewerMuteButton.addEventListener('click', () => {
  video.muted = !video.muted;
  updateMuteIcons();
});

videoFileInput.addEventListener('change', () => {
  const file = videoFileInput.files?.[0];
  videoFileInput.value = '';
  if (!file) return;

  const isVideo =
    file.type.startsWith('video/') || /\.(mp4|webm|mkv|mov|m4v)$/i.test(file.name);
  if (!isVideo) {
    showToast('Pilih file video (.mp4, .webm, atau .mkv).', 'error');
    return;
  }

  loadLocalVideo(file);
});

subtitleInput.addEventListener('change', () => {
  const file = subtitleInput.files?.[0];
  subtitleInput.value = '';
  if (!file) return;

  if (!/\.(srt|vtt)$/i.test(file.name)) {
    showToast('Subtitle harus berformat .srt atau .vtt.', 'error');
    return;
  }

  void loadSubtitle(file);
});

urlForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const value = urlInput.value.trim();
  if (!value) return;
  loadRemoteVideoUrl(value);
});

chatForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const roomId = activeRoomId;
  const text = chatInput.value.trim();
  if (!roomId || !text) return;

  chatInput.value = '';
  void sendMessage(roomId, currentNickname(), text.slice(0, 500), 'user').catch(
    (error: unknown) => {
      console.error('[Chat] Gagal mengirim pesan:', error);
      showToast('Pesan gagal terkirim.', 'error');
    },
  );
});

window.addEventListener('beforeunload', () => {
  void rtcSession?.destroy();
  void oncamSession?.hangup();
  if (activeRoomId) void clearEffects(activeRoomId);
  revokeLocalObjectUrl();
  revokeSubtitleUrl();
});

// Reaksi & prank real-time
document.querySelectorAll<HTMLButtonElement>('[data-effect]').forEach((button) => {
  button.addEventListener('click', () => {
    const type = button.dataset.effect as EffectType | undefined;
    if (!type) return;
    if (type === 'jumpscare' || type === 'blackout') {
      triggerPrank(type);
      return;
    }
    void sendEffect(type);
  });
});

fxFullscreenButton.addEventListener('click', () => {
  if (document.fullscreenElement) {
    void document.exitFullscreen();
    return;
  }
  void cinemaCanvas.requestFullscreen().catch(() => {
    showToast('Browser tidak mengizinkan fullscreen.', 'error');
  });
});

// Saat tombol fullscreen native video ditekan, alihkan ke container agar layer efek ikut terlihat.
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement === video && !fullscreenRedirecting) {
    fullscreenRedirecting = true;
    void document.exitFullscreen().finally(() => {
      void cinemaCanvas.requestFullscreen().catch(() => {
        // Diabaikan: browser bisa menolak karena kehilangan user gesture.
      });
      fullscreenRedirecting = false;
    });
  }

  const active = document.fullscreenElement === cinemaCanvas;
  fxFullscreenOpen.classList.toggle('hidden', active);
  fxFullscreenClose.classList.toggle('hidden', !active);
});

// Oncam handlers
async function refreshMicDevices(): Promise<void> {
  if (!navigator.mediaDevices?.enumerateDevices) return;
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const inputs = devices.filter((d) => d.kind === 'audioinput');
    const current = oncamMicSelect.value;
    oncamMicSelect.innerHTML = '';

    const def = document.createElement('option');
    def.value = '';
    def.textContent = 'Mikrofon default';
    oncamMicSelect.append(def);

    inputs.forEach((d, idx) => {
      const opt = document.createElement('option');
      opt.value = d.deviceId;
      opt.textContent = d.label || `Mikrofon ${idx + 1}`;
      oncamMicSelect.append(opt);
    });

    if (current && inputs.some((d) => d.deviceId === current)) {
      oncamMicSelect.value = current;
    }
  } catch (error) {
    console.warn('[VC Audio] enumerateDevices gagal:', error);
  }
}

oncamStartBtn.addEventListener('click', () => {
  void (async () => {
    await beginOncam();
    await refreshMicDevices();
  })();
});

oncamMicBtn.addEventListener('click', () => {
  void (async () => {
    if (!oncamSession) return;
    const enabled = await oncamSession.toggleMic();
    document.getElementById('oncam-mic-on')?.classList.toggle('hidden', !enabled);
    document.getElementById('oncam-mic-off')?.classList.toggle('hidden', enabled);
    if (activeRoomId) {
      void setOncamParticipant(activeRoomId, {
        userId,
        name: currentNickname(),
        joinedAt: Date.now(),
        micMuted: !enabled,
      }).catch((error: unknown) => console.warn('[VC Audio] sync mute gagal:', error));
    }
  })();
});

oncamMicDeviceBtn.addEventListener('click', () => {
  oncamMicDeviceMenu.classList.toggle('hidden');
});

oncamMicSelect.addEventListener('change', () => {
  const deviceId = oncamMicSelect.value;
  if (!deviceId || !oncamSession) return;
  void (async () => {
    const label = await oncamSession.replaceMic(deviceId);
    if (label) {
      showToast(`Mikrofon: ${label}`, 'success');
      await refreshMicDevices();
      oncamMicSelect.value = deviceId;
    }
  })();
});

oncamAudioUnlock.addEventListener('click', () => {
  void playRemoteOncamAudio();
});

oncamCamBtn.addEventListener('click', () => {
  void (async () => {
    if (!oncamSession) return;
    const enabled = await oncamSession.toggleCamera();
    document.getElementById('oncam-cam-on')?.classList.toggle('hidden', !enabled);
    document.getElementById('oncam-cam-off')?.classList.toggle('hidden', enabled);
  })();
});

oncamHangupBtn.addEventListener('click', () => {
  void (async () => {
    await oncamSession?.hangup();
    oncamSession = null;
    resetOncamUi();
    oncamMicDeviceMenu.classList.add('hidden');
    showToast('Video call diakhiri.', 'info');
  })();
});

oncamHeader.addEventListener('click', () => {
  const collapsed = oncamBody.classList.toggle('hidden');
  oncamChevronDown.classList.toggle('hidden', collapsed);
  oncamChevronUp.classList.toggle('hidden', !collapsed);
});

// Download QR donasi (opsional, elemen bisa tidak ada setelah redesign)
donationDownload?.addEventListener('click', () => {
  const source = donationSettings.qrImageUrl;
  if (!source) {
    showToast('Gambar QR belum tersedia.', 'info');
    return;
  }

  const saveLink = (href: string): void => {
    const link = document.createElement('a');
    link.href = href;
    link.download = 'qr-dana-nobarkita.png';
    document.body.append(link);
    link.click();
    link.remove();
  };

  if (source.startsWith('data:')) {
    saveLink(source);
    return;
  }

  void fetch(source)
    .then((response) => response.blob())
    .then((blob) => {
      const objectUrl = URL.createObjectURL(blob);
      saveLink(objectUrl);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    })
    .catch(() => window.open(source, '_blank', 'noopener'));
});

// Navbar handlers
document.querySelectorAll('[data-nav-start]').forEach((btn) => {
  btn.addEventListener('click', () => {
    showLanding();
    document.documentElement.scrollTop = 0;
  });
});

document.querySelector('[data-nav-home]')?.addEventListener('click', (e) => {
  e.preventDefault();
  void leaveRoom();
  showLanding();
});

/* -------------------------------------------------------------------------- */
/*                                  Bootstrap                                 */
/* -------------------------------------------------------------------------- */

function bootstrap(): void {
  const ticketTime = document.getElementById('ticket-time');
  if (ticketTime) {
    const now = new Date();
    ticketTime.textContent = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  createIcons({
    icons: {
      Captions,
      ChevronDown,
      ChevronUp,
      Clapperboard,
      Copy,
      Film,
      FolderOpen,
      Heart,
      Home,
      Info,
      Link2,
      Lock,
      LogIn,
      LogOut,
      Maximize2,
      MessageCircle,
      Mic,
      MicOff,
      Minimize2,
      MoonStar,
      Mountain,
      Pause,
      PhoneOff,
      Play,
      PlayCircle,
      Popcorn,
      Send,
      ShieldCheck,
      Sparkles,
      Ticket,
      Sun,
      Sunset,
      Trees,
      TriangleAlert,
      Users,
      Video,
      VideoOff,
      Volume2,
      VolumeX,
    },
  });

  initRoomTheme();

  nicknameInput.value = nickname;
  joinNicknameInput.value = nickname;
  updateOncamNameLabels();
  animateLobbyEntrance(landingView);

  if (!isFirebaseConfigured) {
    configWarning.classList.remove('hidden');
    setButtonsDisabled(true);
    createButton.title = 'Firebase belum dikonfigurasi';
    joinButton.title = 'Firebase belum dikonfigurasi';
  }

  const roomFromUrl = getRoomFromUrl();
  if (roomFromUrl) {
    mainNavbar.classList.add('hidden');
    roomCodeInput.value = roomFromUrl;
    openJoinModal();
    if (nickname.length >= 2 && isFirebaseConfigured) {
      window.setTimeout(() => {
        void openRoom(roomFromUrl);
      }, 700);
    }
  }
}

bootstrap();
