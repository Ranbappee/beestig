import { clientIp, json, readJson, redirect, siteUrl } from './_lib/http.js';
import { confirmSubscription, subscribe, unsubscribe } from './_lib/newsletter.js';
import { allowAll } from './_lib/throttle.js';
import { clean, isEmail, normalizeEmail } from './_lib/util.js';

/**
 * GET /api/newsletter?confirm=<token>     → bevestigen (link uit de mail), terug naar /nieuws
 * GET /api/newsletter?unsubscribe=<token> → uitschrijven (link onderaan elke nieuwsbrief)
 */
export async function GET(req) {
  const params = new URL(req.url).searchParams;
  const site = siteUrl(req);
  if (params.has('confirm')) {
    const ok = await confirmSubscription(params.get('confirm'));
    return redirect(`${site}/nieuws?nieuwsbrief=${ok ? 'bevestigd' : 'ongeldig'}#nieuwsbrief`);
  }
  if (params.has('unsubscribe')) {
    const ok = await unsubscribe(params.get('unsubscribe'));
    return redirect(`${site}/nieuws?nieuwsbrief=${ok ? 'uitgeschreven' : 'ongeldig'}#nieuwsbrief`);
  }
  return json({ error: 'Niets te doen.' }, 400);
}

/**
 * POST /api/newsletter { email, name }               → inschrijven (bevestigingsmail volgt)
 * POST /api/newsletter?unsubscribe=<token>            → één-klik-uitschrijven (RFC 8058, Gmail/Yahoo)
 */
export async function POST(req) {
  const params = new URL(req.url).searchParams;
  if (params.has('unsubscribe')) {
    await unsubscribe(params.get('unsubscribe'));
    return new Response(null, { status: 200 });
  }

  const body = (await readJson(req)) ?? {};
  if (body.website) return json({ ok: true }); // honeypot
  const email = normalizeEmail(body.email);
  if (!isEmail(email)) return json({ error: 'Dat e-mailadres lijkt niet te kloppen.' }, 400);
  const ok = await allowAll([
    [`newsletter:email:${email}`, 3, 3600],
    [`newsletter:ip:${clientIp(req)}`, 10, 3600],
  ]);
  if (!ok) return json({ error: 'Even rustig aan: probeer het later opnieuw.' }, 429);

  const result = await subscribe({ email, name: clean(body.name, 80), source: clean(body.source, 30) || 'site', site: siteUrl(req) });
  if (result.error) return json({ error: result.error }, 400);
  return json({ ok: true, status: result.status, mailed: result.mailed ?? false });
}
