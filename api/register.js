import { insertRegistration, parseRegistration, publicForms } from './_lib/forms.js';
import { clientIp, json, readJson, siteUrl } from './_lib/http.js';
import { registrationConfirmation, registrationNotice, sendMail, shiftConfirmation } from './_lib/mail.js';
import { subscribe } from './_lib/newsletter.js';
import { parseSignup, signupForShift } from './_lib/shifts.js';
import { allow } from './_lib/throttle.js';

/** GET /api/register → de formulieren (velden, open of dicht). */
export function GET() {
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
  await insertRegistration(parsed.kind, parsed.data);

  const [confirmation] = await Promise.allSettled([
    sendMail({ to: parsed.data.email, ...registrationConfirmation({ ...parsed, site }) }),
    sendMail({ to: process.env.NOTIFY_EMAIL, replyTo: parsed.data.email, ...registrationNotice({ ...parsed, site }) }),
    parsed.data.newsletter && subscribe({ email: parsed.data.email, name: parsed.data.name, source: parsed.kind, site }),
  ]);
  return json({ ok: true, mailed: confirmation.value === true });
}
