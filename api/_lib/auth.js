import { currentUser } from './accounts.js';
import { sameSecret } from './util.js';

/*
 * Beheer kan op twee manieren:
 *  1. het gedeelde wachtwoord (ADMIN_PASSWORD) als "Authorization: Basic ..."-header, of
 *  2. ingelogd zijn met een account waarvan het e-mailadres in ADMIN_EMAILS staat.
 * Zonder beide is het beheer dicht. Een andere site kan geen Authorization-header meesturen
 * en de sessiecookie is SameSite=Lax, dus CSRF is uitgesloten.
 */
export async function isAdmin(req) {
  const password = process.env.ADMIN_PASSWORD;
  const header = req.headers.get('authorization') ?? '';
  if (password && header.startsWith('Basic ')) {
    const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
    if (sameSecret(decoded.slice(decoded.indexOf(':') + 1), password)) return true;
  }
  const user = await currentUser(req).catch(() => null);
  return Boolean(user?.isAdmin);
}

export function unauthorized() {
  const configured = Boolean(process.env.ADMIN_PASSWORD || process.env.ADMIN_EMAILS);
  return new Response(JSON.stringify({ error: configured ? 'Verkeerd wachtwoord.' : 'Het beheer is nog niet ingesteld.' }), {
    status: 401,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/** Extra slot op de deur: wijzigingen enkel als JSON. */
export const isJsonRequest = (req) => (req.headers.get('content-type') ?? '').startsWith('application/json');

/** MCP-server: een vast geheim token als Bearer-header. */
export function isMcpClient(req) {
  const token = process.env.MCP_TOKEN;
  const header = req.headers.get('authorization') ?? '';
  return Boolean(token && token.length >= 24 && header.startsWith('Bearer ') && sameSecret(header.slice(7), token));
}
