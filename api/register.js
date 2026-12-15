import { FORMS, insertRegistration, parseRegistration, publicForms } from './_lib/forms.js';
import { clientIp, json, readJson, siteUrl } from './_lib/http.js';
import { registrationConfirmation, registrationNotice, sendMail, shiftConfirmation } from './_lib/mail.js';
import { subscribe } from './_lib/newsletter.js';
import { parseSignup, signupForShift } from './_lib/shifts.js';
import { payLinkFor, startTicketPayment } from './_lib/tickets.js';
import { allow } from './_lib/throttle.js';

/**
 * GET /api/register → de formulieren (velden, open of dicht).
 * GET /api/register?betaal=<id> → de betaallink uit de mail: stuurt door naar een verse betaalpagina.
 */
export async function GET(req) {
  const pay = new URL(req.url).searchParams.get('betaal');
  if (pay !== null) {
    const site = siteUrl(req);
    if (!(await allow(`betaal:${clientIp(req)}`, 30, 600))) return Response.redirect(`${site}/betaald?fout=druk`, 303);
    const { redirect } = await startTicketPayment(pay, site);
    return new Response(null, { status: 303, headers: { location: redirect, 'cache-control': 'no-store' } });
  }
  return json(publicForms(), 200, {
    'cache-control': 'public, max-age=0, must-revalidate',
    'vercel-cdn-cache-control': 'max-age=60',
  });
}

/** POST /api/register → inschrijving (of shift) bewaren en bevestigen. */
export async function POST(req) {
  const body = await readJson(req);
  // Honeypot: mensen zien dit veld niet, spambots vullen het in. Doe alsof alles goed ging.
  if (body?.website) return json({ ok: true });
  // Quiz en bingo: inschrijven en betalen gaat enkel via Ticketbalie, zodat niemand een plaats heeft zonder te betalen.
  const ticketUrl = FORMS[body?.kind]?.ticketUrl;
  if (ticketUrl) return json({ error: 'Inschrijven gaat via Ticketbalie: daar koop je meteen je ticket.', redirect: ticketUrl }, 410);
  if (!(await allow(`register:${clientIp(req)}`, 20, 600))) return json({ error: 'Even rustig aan: probeer het over een paar minuten opnieuw.' }, 429);

  const site = siteUrl(req);

  if (body?.kind === 'shift') {
    const parsed = parseSignup(body);
    if (parsed.error) return json({ error: parsed.error }, 400);
    const result = await signupForShift(parsed.signup);
    if (result.error) return json({ error: result.error }, 409);
    const mailed = await sendMail({ to: parsed.signup.email, ...shiftConfirmation({ name: parsed.signup.name, shift: result.shift, site }) });
    return json({ ok: true, mailed });
  }

  const parsed = parseRegistration(body);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const id = await insertRegistration(parsed.kind, parsed.data);
  // Quiz en bingo all-in: meteen een eigen betaallink (alleen als Stripe ingesteld is).
  const pay = payLinkFor(parsed.kind, parsed.data, id, site);

  const [confirmation] = await Promise.allSettled([
    sendMail({ to: parsed.data.email, ...registrationConfirmation({ ...parsed, site, pay }) }),
    sendMail({ to: process.env.NOTIFY_EMAIL, replyTo: parsed.data.email, ...registrationNotice({ ...parsed, site, pay }) }),
    parsed.data.newsletter && subscribe({ email: parsed.data.email, name: parsed.data.name, source: parsed.kind, site }),
  ]);
  return json({ ok: true, mailed: confirmation.value === true, pay });
}
