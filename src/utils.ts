/** console.log yang hanya aktif saat development (`npm run dev`), senyap di build produksi. */
export function debugLog(...args: unknown[]): void {
  if (import.meta.env.DEV) console.log(...args);
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Kode room 6 karakter, tanpa huruf/angka yang mudah tertukar (O/0, I/1). */
export function generateRoomCode(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);

  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

export function normalizeRoomCode(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

/** 125 -> "00:02:05" */
export function formatTime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '00:00:00';

  const seconds = Math.floor(totalSeconds % 60);
  const minutes = Math.floor((totalSeconds / 60) % 60);
  const hours = Math.floor(totalSeconds / 3600);

  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
}

export function readTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error(`Gagal membaca file ${file.name}`));
    reader.readAsText(file);
  });
}

/**
 * Mengubah subtitle .srt menjadi .vtt yang valid untuk elemen <track>.
 * File .vtt yang sudah benar akan dinormalisasi tanpa diubah formatnya.
 */
export function toVtt(source: string): string {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

  if (/^WEBVTT/.test(text.trimStart())) {
    return text.trimStart();
  }

  const body = text
    // 00:01:20,500 -> 00:01:20.500 (SRT memakai koma, VTT memakai titik)
    .replace(/(\d{1,2}:\d{2}:\d{2}),(\d{1,3})/g, '$1.$2')
    // Buang tag gaya ASS yang tidak dikenal browser.
    .replace(/\{\\[^}]*\}/g, '')
    .trim();

  return `WEBVTT\n\n${body}\n`;
}

/**
 * Menormalkan direct video URL. Link Google Drive "file/d/ID/view" diubah
 * menjadi direct download. YouTube tidak didukung oleh elemen <video>.
 */
export function normalizeStreamUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (!/^https?:$/.test(url.protocol)) return null;
    if (/(^|\.)youtube\.com$/.test(url.hostname) || /(^|\.)youtu\.be$/.test(url.hostname)) {
      return null;
    }

    if (/(^|\.)drive\.google\.com$/.test(url.hostname)) {
      const fromQuery = url.searchParams.get('id');
      const fromPath = url.pathname.match(/\/file\/d\/([^/]+)/)?.[1];
      const fileId = fromQuery ?? fromPath;
      return fileId ? `https://drive.google.com/uc?export=download&id=${fileId}` : null;
    }

    return url.toString();
  } catch {
    return null;
  }
}

export function createSessionId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Ambil parameter ?room= dari URL saat ini. */
export function getRoomFromUrl(): string {
  return normalizeRoomCode(new URLSearchParams(window.location.search).get('room') ?? '');
}
