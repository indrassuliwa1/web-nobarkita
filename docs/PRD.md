
PRD: NobarKita (TypeScript + Tailwind + GSAP Edition)


1. Product Overview

• Nama Proyek: NobarKita
• Tujuan: Aplikasi web watch party privat untuk 2 orang dengan sinkronisasi pemutaran video real-time, dukungan subtitle .srt/.vtt, live chat, serta transisi UI yang halus menggunakan GSAP.
• Arsitektur: 100% Serverless / Free Tier (Frontend di-host di Vercel/Netlify, sinkronisasi via Firebase Realtime Database).

2. Tech Stack & Dependencies

• Build Tool: Vite (Vanilla TypeScript template: npm create vite@latest nobar-kita -- --template vanilla-ts)
• Language: TypeScript (Strict Mode)
• Styling: Tailwind CSS v3/v4 + PostCSS
• Animations: GSAP (gsap) untuk animasi masuk, transisi Lobby ke Room, mikro-interaksi tombol, dan pesan chat baru.
• Backend / Sync: Firebase JS SDK (firebase/app, firebase/database) menggunakan paket gratis (Spark Plan).
• Icons: Lucide Icons (lucide) untuk ikon kontrol pemutar video dan UI yang bersih.

3. Core Features & Functional Requirements


A. Room Management (Lobby View)

1. Nickname Input: Input nama pengguna (disimpan di localStorage agar tidak perlu mengetik ulang).
2. Create Room: Membuat kode room 6 karakter acak (contoh: NB89XK) dan menyimpannya ke Firebase.
3. Join Room: Memasukkan kode room secara manual atau otomatis mendeteksi query parameter URL (?room=NB89XK).
4. Share Link: Tombol "Salin Link Undangan" dengan notifikasi toast animasi GSAP saat berhasil disalin.

B. Video Engine & Subtitle Loader (Dual Mode)

1. Mode 1: Local File (Utama): Memuat file video (.mp4, .mkv, .webm) dari perangkat pengguna menggunakan URL.createObjectURL(file). Nol kuota streaming & tanpa upload.
2. Mode 2: Direct URL: Input untuk menempelkan direct stream link (.mp4 / Google Drive direct link).
3. Auto .srt to .vtt Subtitle Converter:
	• Input <input type="file" accept=".srt,.vtt"> untuk memuat subtitle dari perangkat.
	• Buat fungsi utility TypeScript untuk mengubah format timestamp .srt (koma 00:01:20,500) menjadi .vtt (titik 00:01:20.500), menambahkan header WEBVTT, lalu memasangnya ke elemen <track> pada <video>.

C. Real-Time Playback Sync (TypeScript Interfaces)

Gunakan interface TypeScript yang ketat untuk struktur data di Firebase (rooms/{roomId}/videoState):
typescript
interface VideoState {
  isPlaying: boolean;
  currentTime: number;
  updatedAt: number;
  updatedBy: string; // userId unik per sesi
}
Gunakan kode dengan hati-hati.
Aturan Sinkronisasi Anti-Loop:
• Gunakan flag isRemoteAction: boolean = false saat menerapkan perubahan dari Firebase ke <video> lokal agar event onplay, onpause, dan onseeked tidak memicu pengiriman balik ke Firebase.
• Toleransi selisih waktu (drift tolerance): Hanya sinkronkan video.currentTime jika Math.abs(localTime - remoteTime) > 1.5 detik agar video tidak patah-patah (stuttering) karena perbedaan ping jaringan.

D. Live Chat & System Events

• Struktur data pesan (rooms/{roomId}/messages):typescript
interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  type: 'user' | 'system';
  timestamp: number;
}
Gunakan kode dengan hati-hati.
• System Events: Kirim pesan tipe 'system' otomatis saat seseorang masuk room, menekan pause, atau mengganti sumber video (contoh: "Rizky mem-pause film pada 01:14:22").
• Presence Indicator: Menampilkan status pasangan (Online / Menunggu pasangan...).

4. GSAP Animation Specifications

Implementasikan animasi GSAP di src/animations.ts untuk memberikan kesan aplikasi premium:
1. Lobby Entrance: Staggered fade-in & slide-up (y: 20, opacity: 0) pada kartu input lobby saat halaman pertama kali dibuka.
2. View Transition (Lobby -> Room): Animasi fade-out dan scale-down pada Lobby, diikuti fade-in pada antarmuka Room.
3. Chat Message Pop-in: Setiap pesan chat baru yang masuk dianimasikan dengan gsap.from() (y: 12, opacity: 0, duration: 0.3, ease: "power2.out").
4. Toast Notification: Notifikasi mengambang di pojok atas saat menyalin link room atau saat pasangan melakukan pause/play.

5. UI/UX Design Guidelines

• Color Palette: Cinematic Dark Mode (bg-slate-950 untuk latar utama, bg-slate-900 untuk panel chat, aksen indigo-500 / rose-500).
• Responsive Grid:
	• Desktop (lg:): grid-cols-12 (9 kolom untuk Video Player, 3 kolom untuk Live Chat dengan tinggi penuh h-screen).
	• Mobile: Video player menempel di atas (sticky top-0 z-20), panel chat mengisi sisa ruang di bawahnya.

6. Struktur Folder Proyek

Tampilkan Kode
Download diagram SVG

7. Edge Cases & Autoplay Handling

• Browser memblokir video.play() otomatis jika pengguna belum berinteraksi dengan DOM. Sediakan modal/overlay "Siap Nonton / Klik untuk Sinkronisasi" saat pertama kali masuk ke Room agar audio & video context langsung aktif.
