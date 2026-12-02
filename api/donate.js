import { activeProjects } from './_lib/db.js';
import { getStripe, json, parseDonation, siteUrl } from './_lib/donation.js';

/**
 * POST /api/donate → maakt een Stripe Checkout-sessie en geeft de betaal-URL terug.
 * De gift komt pas in de database via de webhook, als hij echt betaald is.
 */
export async function POST(req) {
  const stripe = getStripe();
  if (!stripe) return json({ error: 'Online doneren staat nog niet open. Probeer het binnenkort opnieuw.' }, 503);

  const body = await req.json().catch(() => null);
  const projects = await activeProjects();
  const gift = parseDonation(body, projects.map((p) => p.slug));
  if (gift.error) return json({ error: gift.error }, 400);

  const project = projects.find((p) => p.slug === gift.projectSlug);
  const site = siteUrl(req);
  const back = gift.projectSlug === 'warme-pot' ? `${site}/#doneer` : `${site}/actie/${gift.projectSlug}`;
  const metadata = { project: gift.projectSlug, name: gift.name, message: gift.message };

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      submit_type: 'donate',
      locale: 'nl',
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'eur',
            unit_amount: gift.amountCents,
            product_data: {
              name: `Gift voor ${project.name}`,
              description: 'Een Beestig Warme Winter, voor Gentse jongeren zonder thuis',
            },
          },
        },
      ],
      metadata,
      payment_intent_data: { description: `Een Beestig Warme Winter: ${project.name}`, metadata },
      custom_text: {
        submit: { message: 'Alles gaat naar Gent Samen Solidair, Exit vzw, Reno vzw en Hospitality Hotel. Bedankt!' },
      },
      success_url: `${site}/bedankt?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: back,
    });
    return json({ url: session.url });
  } catch (error) {
    console.error('[donate]', error);
    return json({ error: 'De betaalpagina kon niet geopend worden. Probeer het opnieuw.' }, 502);
  }
}
