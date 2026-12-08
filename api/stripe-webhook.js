import { getStripe, processPaidSession, recordRefund } from './_lib/gifts.js';
import { json, siteUrl } from './_lib/http.js';
import { processTicketSession } from './_lib/tickets.js';

const PAID_EVENTS = new Set(['checkout.session.completed', 'checkout.session.async_payment_succeeded']);

/**
 * POST /api/stripe-webhook
 *  - betaalde sessies → gift bewaren, bedankmail (Bancontact kan asynchroon bevestigen),
 *    of een ticket voor quiz/bingo: inschrijving bevestigd, bedrag op de teller
 *  - charge.refunded  → het terugbetaalde deel telt niet meer mee op de teller
 * Een fout geeft 500, dan probeert Stripe het later opnieuw; alles is idempotent.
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

  if (PAID_EVENTS.has(event.type)) {
    // Een ticket (quiz/bingo) of een gift: elk deel negeert de sessies van het andere.
    const site = siteUrl(req);
    (await processTicketSession(event.data.object, site)) ?? (await processPaidSession(event.data.object, site));
  } else if (event.type === 'charge.refunded') {
    const charge = event.data.object;
    const paymentIntent = typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id;
    await recordRefund(paymentIntent, charge.amount_refunded);
  }
  return json({ received: true });
}
