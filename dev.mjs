// Lokaal: `bun run dev` → http://localhost:3000 (of `bun dev.mjs 3210`). Doet wat Vercel doet:
// public/ serveren (cleanUrls), /actie/<naam> naar api/actie.js, api/*.js als functies draaien, en de
// headers uit vercel.json zetten (ook de Content-Security-Policy, zodat je problemen lokaal ziet).
import config from './vercel.json' with { type: 'json' };

const port = Number(process.env.PORT || process.argv[2]) || 3000;
const headerRules = config.headers.map((rule) => ({ pattern: new RegExp(`^${rule.source}$`), headers: rule.headers }));

function withHeaders(pathname, response) {
  for (const rule of headerRules) {
    if (!rule.pattern.test(pathname)) continue;
    // Lokaal over http: upgrade-insecure-requests zou alles naar https sturen.
    for (const { key, value } of rule.headers) response.headers.set(key, value.replace('; upgrade-insecure-requests', ''));
  }
  return response;
}

async function staticFile(pathname) {
  const candidates = pathname.endsWith('/') ? [`${pathname}index.html`] : [pathname, `${pathname}.html`];
  for (const candidate of candidates) {
    const file = Bun.file(`public${candidate}`);
    if (await file.exists()) return new Response(file);
  }
  return new Response(Bun.file('public/404.html'), { status: 404, headers: { 'content-type': 'text/html' } });
}

Bun.serve({
  port,
  async fetch(req) {
    const { pathname } = new URL(req.url);
    // De rewrite uit vercel.json: /actie/<naam> → /api/actie?slug=<naam>.
    const api = pathname.startsWith('/actie/') ? `/api/actie?slug=${pathname.slice(7)}` : pathname;
    if (!api.startsWith('/api/')) return withHeaders(pathname, await staticFile(pathname));
    const mod = await import(`./api/${api.slice(5).split('?')[0]}.js`).catch(() => null);
    const handler = mod?.[req.method];
    if (!handler) return new Response('Not found', { status: 404 });
    try {
      return withHeaders(pathname, await handler(api === pathname ? req : new Request(new URL(api, req.url), req)));
    } catch (error) {
      console.error(error);
      return Response.json({ error: 'internal_error' }, { status: 500 });
    }
  },
});

console.log(`http://localhost:${port}`);
