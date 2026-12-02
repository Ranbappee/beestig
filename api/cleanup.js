import { runCleanup } from './_lib/cleanup.js';
import { json } from './_lib/http.js';
import { sameSecret } from './_lib/util.js';

/**
 * GET /api/cleanup — dagelijks om 4 uur door Vercel Cron (zie vercel.json).
 * Vercel stuurt "Authorization: Bearer <CRON_SECRET>" mee; zonder dat geheim doet dit niets.
 */
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  const header = req.headers.get('authorization') ?? '';
  if (!secret || !header.startsWith('Bearer ') || !sameSecret(header.slice(7), secret)) return json({ error: 'unauthorized' }, 401);
  return json({ ok: true, ...(await runCleanup()) });
}
