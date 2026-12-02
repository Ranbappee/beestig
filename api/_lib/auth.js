import { createHash, timingSafeEqual } from 'node:crypto';

const sha = (value) => createHash('sha256').update(value).digest();

/*
 * Beheer: de beheerpagina stuurt het wachtwoord mee als "Authorization: Basic ..."-header.
 * Een andere site kan die header niet meesturen, dus CSRF is uitgesloten. Zonder
 * ADMIN_PASSWORD is het beheer dicht, nooit open. We sturen bewust geen
 * WWW-Authenticate terug, zodat de browser geen eigen loginvenster toont.
 */
export function isAdmin(req) {
  const password = process.env.ADMIN_PASSWORD;
  const header = req.headers.get('authorization') ?? '';
  if (!password || !header.startsWith('Basic ')) return false;
  const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
  const given = decoded.slice(decoded.indexOf(':') + 1);
  return timingSafeEqual(sha(given), sha(password));
}

export function unauthorized() {
  const configured = Boolean(process.env.ADMIN_PASSWORD);
  return new Response(JSON.stringify({ error: configured ? 'Verkeerd wachtwoord.' : 'Het beheer is nog niet ingesteld (ADMIN_PASSWORD ontbreekt).' }), {
    status: 401,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/** Extra slot op de deur: wijzigingen enkel als JSON. */
export const isJsonRequest = (req) => (req.headers.get('content-type') ?? '').startsWith('application/json');
