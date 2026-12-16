/** Struktur data yang dipakai bersama oleh UI dan Firebase. */

export interface VideoState {
  isPlaying: boolean;
  currentTime: number;
  updatedAt: number;
  /** userId unik per sesi (per tab). */
  updatedBy: string;
}

export interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  type: 'user' | 'system';
  timestamp: number;
}

export interface RoomMeta {
  createdAt: number;
  hostName: string;
  /** userId pembuat room. Dipakai untuk menentukan host vs viewer. */
  hostId: string | null;
  /** Direct URL yang dibagikan ke pasangan. Null saat memakai file lokal. */
  videoUrl: string | null;
}

export interface Presence {
  name: string;
  online: boolean;
  lastSeen: number;
}

export type ToastVariant = 'info' | 'success' | 'error';

/** Jenis efek real-time yang dikirim lewat room Firebase. */
export type EffectType =
  | 'heart'
  | 'laugh'
  | 'scared'
  | 'hide'
  | 'fire'
  | 'jumpscare'
  | 'blackout';

/** Satu event efek di `rooms/{roomId}/effects`. */
export interface RoomEffect {
  id: string;
  type: EffectType;
  senderId: string;
  timestamp: number;
}

/** Konfigurasi section dukungan / QR DANA di `settings/donation`. */
export interface DonationSettings {
  isActive: boolean;
  title: string;
  description: string;
  accountName: string;
  qrImageUrl: string;
  updatedAt?: number;
}

export const DEFAULT_DONATION: DonationSettings = {
  isActive: false,
  title: 'Dukung NobarKita Tetap Gratis',
  description:
    'Bantu traktir kopi & biaya server biar pengalaman nonton bareng makin lancar tanpa iklan.',
  accountName: '',
  qrImageUrl: '',
};
