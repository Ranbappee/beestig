import { summary } from './_lib/db.js';
import { GOAL_CENTS, getStripe, json } from './_lib/donation.js';
import { mailConfigured } from './_lib/mail.js';

/** GET /api/donations[?voor=slug] → teller, totalen per actie en de warme muur. */
export async function GET(req) {
  const voor = new URL(req.url).searchParams.get('voor');
  const data = await summary(voor || null);
  // Browser: altijd vers (live teller). Vercel-CDN: max. 10 s oud, zodat duizend bezoekers geen duizend queries zijn.
  return json({ goalCents: GOAL_CENTS, donationsOpen: Boolean(getStripe()), mailOn: mailConfigured(), ...data }, 200, {
    'cache-control': 'public, max-age=0, must-revalidate',
    'vercel-cdn-cache-control': 'max-age=10, stale-while-revalidate=20',
  });
}
