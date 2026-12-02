import { getProject, recordDonation } from './db.js';
import { actionDonation, donationThanks, sendMail } from './mail.js';

/**
 * Verwerkt een betaalde Checkout-sessie: gift bewaren en (alleen de eerste keer) de mails sturen.
 * Wordt aangeroepen door de webhook én door de bedankpagina; wie eerst komt, telt. Idempotent.
 * Geeft null terug voor sessies die niet van ons formulier zijn of niet betaald.
 */
export async function processPaidSession(session, site) {
  if (session.payment_status !== 'paid' || !session.metadata?.project) return null;

  const { project: projectSlug, name, message } = session.metadata;
  const email = session.customer_details?.email ?? null;
  const amountCents = session.amount_total;
  const isNew = await recordDonation({ id: session.id, projectSlug, amountCents, name, message, email });
  const project = await getProject(projectSlug);
  const projectName = project?.name ?? 'Een Beestig Warme Winter';

  if (isNew) {
    await Promise.allSettled([
      sendMail({ to: email, ...donationThanks({ name, amountCents, projectName, projectSlug, site }) }),
      project?.owner_email
        ? sendMail({
            to: project.owner_email,
            ...actionDonation({ ownerName: project.owner_name, projectName, slug: projectSlug, amountCents, donorName: name, message, site }),
          })
        : null,
    ]);
  }
  return { amountCents, projectSlug, projectName, name: name || null };
}
