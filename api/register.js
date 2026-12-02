import { insertRegistration } from './_lib/db.js';
import { json, siteUrl } from './_lib/donation.js';
import { parseRegistration, publicForms } from './_lib/forms.js';
import { registrationConfirmation, registrationNotice, sendMail } from './_lib/mail.js';

/** GET /api/register → de formulieren (velden, open of dicht). */
export function GET() {
  return json(publicForms(), 200, {
    'cache-control': 'public, max-age=0, must-revalidate',
    'vercel-cdn-cache-control': 'max-age=60',
  });
}

/** POST /api/register → bewaart een inschrijving en stuurt de bevestiging. */
export async function POST(req) {
  const body = await req.json().catch(() => null);
  // Honeypot: mensen zien dit veld niet, spambots vullen het in. Doe alsof alles goed ging.
  if (body?.website) return json({ ok: true });

  const parsed = parseRegistration(body);
  if (parsed.error) return json({ error: parsed.error }, 400);

  await insertRegistration(parsed.kind, parsed.data);

  const site = siteUrl(req);
  const [confirmation] = await Promise.allSettled([
    sendMail({ to: parsed.data.email, ...registrationConfirmation({ ...parsed, site }) }),
    sendMail({ to: process.env.NOTIFY_EMAIL, replyTo: parsed.data.email, ...registrationNotice({ ...parsed, site }) }),
  ]);
  return json({ ok: true, mailed: confirmation.value === true });
}
