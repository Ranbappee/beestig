import { getStripe, json, siteUrl } from './_lib/donation.js';
import { processPaidSession } from './_lib/gifts.js';

const PAID_EVENTS = new Set(['checkout.session.completed', 'checkout.session.async_payment_succeeded']);

/**
 * POST /api/stripe-webhook: bewaart betaalde giften en stuurt de bedankmail.
 * Bancontact kan asynchroon bevestigen, daarom ook async_payment_succeeded.
 * Een fout geeft 500, dan probeert Stripe het later opnieuw (de verwerking is idempotent).
 */
export async function POST(req) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return json({ error: 'not_configured' }, 503);

  let event;
  try {
    event = await stripe.webhooks.constructEventAsync(await req.text(), req.headers.get('stripe-signature') ?? '', secret);
  } catch {
    return json({ error: 'invalid_signature' }, 400);
  }

  if (PAID_EVENTS.has(event.type)) await processPaidSession(event.data.object, siteUrl(req));
  return json({ received: true });
}
