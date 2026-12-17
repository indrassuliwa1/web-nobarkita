# NobarKita

Watch party privat untuk dua orang dengan **P2P video streaming (WebRTC)** — host memilih film, viewer langsung menerima tayangannya, lengkap dengan subtitle, live chat, dan animasi GSAP. Dibangun dengan **Vite + TypeScript (strict) + Tailwind CSS v4 + GSAP + Firebase Realtime Database**.

## Menjalankan

```bash
npm install
cp .env.example .env # Windows PowerShell: Copy-Item .env.example .env
npm run dev
```

Lalu isi `.env` dengan konfigurasi Firebase kamu. Tanpa konfigurasi, aplikasi tetap terbuka tetapi tombol room dinonaktifkan dan muncul peringatan.

Perintah lain:

```bash
npm run typecheck # cek tipe tanpa build
npm run build     # tsc + vite build
npm run preview   # pratinjau hasil build
```

## Setup Firebase

1. Buat project di [Firebase Console](https://console.firebase.google.com/).
2. Tambahkan **Web app**, salin konfigurasi ke `.env`.
3. Buat **Realtime Database** (bukan Firestore). Salin URL database ke `VITE_FIREBASE_DATABASE_URL`.
4. Terapkan aturan dari `database.rules.json` (Realtime Database → Rules → paste → Publish).

> Firebase di sini hanya untuk signaling WebRTC, sinkronisasi status, chat, dan presence. Video/audio **tidak** melewati Firebase. Aturan di repo ini terbuka (`read`/`write` true) agar mudah dicoba — batasi akses sebelum dipakai publik.

## Cara pakai

1. Isi nama panggilan → **Buat Room Baru**. Kode 6 karakter muncul di header.
2. Klik kode room untuk menyalin link undangan (`?room=ABCDEF`).
3. Pasangan membuka link, mengisi nama, lalu masuk sebagai **viewer**.
4. **Host** memilih file film atau direct URL `.mp4`; stream video+audio otomatis dikirim ke viewer.
5. Klik **Siap Nonton** di kedua perangkat untuk mengaktifkan audio/video.
6. Host bisa memuat subtitle `.srt`/`.vtt`; teks subtitle dikirim ke viewer lewat DataChannel.
7. Tombol play/pause dan slider seek di perangkat viewer mengirim perintah ke host.

## Arsitektur

```text
src/
├── main.ts         # bootstrap, lobby/room, role host/viewer, kontrol pemutaran, chat, donasi
├── admin.ts        # halaman admin (login Firebase Auth, pengaturan donasi & QR)
├── oncam.ts        # video call 2 arah (kamera + mic) via WebRTC
├── webrtc.ts       # RTCPeerConnection, signaling Firebase, DataChannel, captureStream
├── webrtcConfig.ts # konfigurasi STUN/TURN & constraints media
├── animations.ts   # GSAP: entrance, transisi view, chat pop-in, toast, overlay
├── firebase.ts     # inisialisasi + CRUD Realtime Database, presence, signaling
├── types.ts        # interface VideoState, ChatMessage, RoomMeta, Presence
├── utils.ts        # kode room, format waktu, konverter SRT → VTT, debugLog
├── style.css       # Tailwind v4 + tema font + scrollbar
└── vite-env.d.ts   # tipe environment Firebase

public/assets/images/   # gambar statis (dipanggil lewat /assets/images/...)
docs/                   # PRD, catatan desain, dan gambar referensi desain
database.rules.json     # aturan Firebase Realtime Database
```

### Alur WebRTC

1. Viewer menulis `rooms/{roomId}/webrtc/viewer`; host mendeteksinya lalu membuat `RTCPeerConnection`.
2. Host menangkap output elemen ...
