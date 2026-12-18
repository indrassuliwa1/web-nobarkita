import { AccessToken } from 'livekit-server-sdk';

/**
 * Vercel Serverless Function: /api/livekit-token
 *
 * Membuat token LiveKit untuk fitur Video Call (kamera & mikrofon).
 * Parameter (query string atau JSON body):
 *   - room: kode room NobarKita (contoh: M2PLHQ)
 *   - name: nama panggilan user (contoh: Indra)
 *
 * Environment yang dibutuhkan (set di Vercel, bukan VITE_*):
 *   LIVEKIT_API_KEY, LIVEKIT_API_SECRET, LIVEKIT_URL
 */

interface ApiRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
  url?: string;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

function firstValue(value: unknown): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === 'string' ? raw.trim() : '';
}

function readFromBody(body: unknown, key: string): string {
  if (!body) return '';

  if (typeof body === 'string') {
    try {
      return firstValue((JSON.parse(body) as Record<string, unknown>)[key]);
    } catch {
      return '';
    }
  }

  if (typeof body === 'object') {
    return firstValue((body as Record<string, unknown>)[key]);
  }

  return '';
}

function readFromUrl(url: string | undefined, key: string): string {
  if (!url) return '';
  try {
    return firstValue(new URL(url, 'http://localhost').searchParams.get(key) ?? '');
  } catch {
    return '';
  }
}

function readField(req: ApiRequest, key: string): string {
  return firstValue(req.query?.[key]) || readFromBody(req.body, key) || readFromUrl(req.url, key);
}

/** Identitas unik per sesi; `name` tetap dipakai sebagai label yang tampil. */
function createIdentity(name: string): string {
  const suffix = Math.random().toString(36).slice(2, 10);
  return `${name}-${suffix}`;
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method && req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'Method tidak didukung. Gunakan GET atau POST.' });
    return;
  }

  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  const url = process.env.LIVEKIT_URL;

  if (!apiKey || !apiSecret || !url) {
    res.status(500).json({
      error: 'LiveKit belum dikonfigurasi di server (LIVEKIT_API_KEY / LIVEKIT_API_SECRET / LIVEKIT_URL).',
    });
    return;
  }

  const room = readField(req, 'room').slice(0, 64);
  const name = readField(req, 'name').slice(0, 24);

  if (!room || !name) {
    res.status(400).json({ error: 'Parameter "room" dan "name" wajib diisi.' });
    return;
  }

  const accessToken = new AccessToken(apiKey, apiSecret, {
    identity: createIdentity(name),
    name,
    ttl: '2h',
  });

  accessToken.addGrant({
    roomJoin: true,
    room,
    canPublish: true,
    canSubscribe: true,
  });

  const token = await accessToken.toJwt();

  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ token, url });
}
