import { isMcpClient } from './_lib/auth.js';
import { siteUrl } from './_lib/http.js';
import { handleMessage } from './_lib/mcp.js';

/*
 * POST /api/mcp — MCP-server (Streamable HTTP, stateless) voor Claude.
 * Verbinden met Claude Code:
 *   claude mcp add --transport http beestig https://<domein>/api/mcp --header "Authorization: Bearer <MCP_TOKEN>"
 */

const jsonResponse = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export async function POST(req) {
  if (!isMcpClient(req)) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), {
      status: 401,
      headers: { 'content-type': 'application/json', 'www-authenticate': 'Bearer realm="beestig"' },
    });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
  }

  const ctx = { site: siteUrl(req) };
  const messages = Array.isArray(body) ? body : [body];
  const responses = (await Promise.all(messages.map((m) => handleMessage(m, ctx)))).filter(Boolean);

  // Enkel notificaties of antwoorden: 202 zonder inhoud (zoals de spec vraagt).
  if (!responses.length) return new Response(null, { status: 202 });
  return jsonResponse(Array.isArray(body) ? responses : responses[0]);
}

/** Geen server-gestuurde stream: GET en DELETE zijn niet nodig voor een stateless server. */
export function GET() {
  return new Response('Method Not Allowed', { status: 405, headers: { allow: 'POST' } });
}

export const DELETE = GET;
