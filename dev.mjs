// Lokaal: `bun run dev` → http://localhost:3000. Doet wat Vercel doet: public/ serveren
// (met cleanUrls en de /actie/-rewrite uit vercel.json) en api/*.js als functies draaien.
const port = Number(process.env.PORT || process.argv[2]) || 3000;

async function staticFile(pathname) {
  if (pathname.startsWith('/actie/')) pathname = '/actie.html';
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
    if (!pathname.startsWith('/api/')) return staticFile(pathname);
    const mod = await import(`./api/${pathname.slice(5)}.js`).catch(() => null);
    const handler = mod?.[req.method];
    if (!handler) return new Response('Not found', { status: 404 });
    try {
      return await handler(req);
    } catch (error) {
      console.error(error);
      return Response.json({ error: 'internal_error' }, { status: 500 });
    }
  },
});

console.log(`http://localhost:${port}`);
