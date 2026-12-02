import { getStripe, json, siteUrl } from './_lib/donation.js';
import { processPaidSession } from './_lib/gifts.js';

/**
 * GET /api/gift?session_id=cs_... → status van een gift, voor de bedankpagina.
 * Is de betaling rond, dan verwerken we ze meteen (ook als de webhook nog niet kwam).
 */
export async function GET(req) {
  const stripe = getStripe();
  const sessionId = new URL(req.url).searchParams.get('session_id') ?? '';
  if (!stripe || !/^cs_[A-Za-z0-9_]{10,200}$/.test(sessionId)) return json({ status: 'unknown' }, 400);

  let session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId);
  } catch {
    return json({ status: 'unknown' }, 404);
  }

  const gift = await processPaidSession(session, siteUrl(req));
  if (gift) return json({ status: 'paid', ...gift });
  // Bancontact en co. kunnen even "processing" blijven; de webhook rondt dan later af.
  return json({ status: session.status === 'complete' ? 'processing' : 'open' });
}
