import { isAdmin, isJsonRequest, unauthorized } from './_lib/auth.js';
import {
  adminData,
  deleteKassa,
  getProject,
  getRegistration,
  insertProject,
  recordDonation,
  setRegistrationStatus,
  updateProject,
} from './_lib/db.js';
import { clean, json, siteUrl, slugify } from './_lib/donation.js';
import { actionOnline, mailConfigured, sendMail } from './_lib/mail.js';

const STATUSES = ['nieuw', 'bevestigd', 'wachtlijst', 'geannuleerd', 'afgehandeld', 'online'];

/** GET /api/admin → alles voor het beheer. */
export async function GET(req) {
  if (!isAdmin(req)) return unauthorized();
  const key = process.env.STRIPE_SECRET_KEY ?? '';
  return json({
    ...(await adminData()),
    config: {
      stripe: Boolean(key),
      stripeMode: key.startsWith('sk_live') ? 'live' : key ? 'test' : null,
      webhook: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
      mail: mailConfigured(),
      notifyEmail: process.env.NOTIFY_EMAIL || null,
      siteUrl: process.env.SITE_URL || null,
    },
  });
}

/** POST /api/admin { action, ... } → kassa, acties, statussen, testmail. */
export async function POST(req) {
  if (!isAdmin(req)) return unauthorized();
  if (!isJsonRequest(req)) return json({ error: 'Verwacht JSON.' }, 415);
  const body = (await req.json().catch(() => null)) ?? {};
  const handler = ACTIONS[body.action];
  if (!handler) return json({ error: 'Onbekende actie.' }, 400);
  return handler(body, req);
}

const ACTIONS = {
  /** Geld dat ter plekke binnenkwam (5% bar, donatievarken, quiz, ...). Telt mee, staat niet op de muur. */
  async kassa(body) {
    const label = clean(body.label, 80);
    const amountCents = Number(body.amountCents);
    if (!label) return json({ error: 'Geef een omschrijving, bv. "Bar 5% vrijdag".' }, 400);
    if (!Number.isInteger(amountCents) || amountCents < 1 || amountCents > 10_000_000) {
      return json({ error: 'Ongeldig bedrag.' }, 400);
    }
    const project = await getProject(String(body.project ?? 'warme-pot'));
    if (!project) return json({ error: 'Onbekende actie.' }, 400);
    await recordDonation({ id: `kassa_${crypto.randomUUID()}`, projectSlug: project.slug, amountCents, name: label, source: 'kassa' });
    return json({ ok: true });
  },

  async 'delete-kassa'(body) {
    const ok = await deleteKassa(String(body.id ?? ''));
    return ok ? json({ ok: true }) : json({ error: 'Niet gevonden (online giften kan je hier niet wissen).' }, 404);
  },

  /** Nieuwe actie (zonder slug) of een bestaande aanpassen (met slug). */
  async project(body) {
    const name = clean(body.name, 60);
    const description = clean(body.description, 300);
    const sort = Number.isInteger(Number(body.sort)) ? Number(body.sort) : 100;
    const active = body.active !== false;
    if (name.length < 2) return json({ error: 'Geef de actie een naam.' }, 400);

    if (body.slug) {
      const ok = await updateProject({ slug: String(body.slug), name, description, sort, active });
      return ok ? json({ ok: true }) : json({ error: 'Actie niet gevonden.' }, 404);
    }
    const slug = slugify(name);
    if (!slug) return json({ error: 'Kies een naam met letters of cijfers.' }, 400);
    const ok = await insertProject({ slug, name, description, sort, active });
    return ok ? json({ ok: true, slug }) : json({ error: 'Er bestaat al een actie met die naam.' }, 409);
  },

  /** Een ingestuurde eigen actie online zetten en de indiener mailen. */
  async 'approve-actie'(body, req) {
    const registration = await getRegistration(String(body.registrationId ?? ''));
    if (!registration || registration.kind !== 'actie') return json({ error: 'Inschrijving niet gevonden.' }, 404);
    if (registration.status === 'online') return json({ error: 'Deze actie staat al online.' }, 409);

    const { title, description, name, email } = registration.data;
    const base = slugify(title) || 'actie';
    let slug = base;
    for (let n = 2; !(await insertProject({ slug, name: title, description, ownerName: name, ownerEmail: email })); n++) {
      if (n > 50) return json({ error: 'Kon geen vrije link maken.' }, 409);
      slug = `${base}-${n}`;
    }
    await setRegistrationStatus(registration.id, 'online');
    const mailed = await sendMail({ to: email, ...actionOnline({ ownerName: name, projectName: title, slug, site: siteUrl(req) }) });
    return json({ ok: true, slug, mailed });
  },

  async status(body) {
    if (!STATUSES.includes(body.status)) return json({ error: 'Ongeldige status.' }, 400);
    const ok = await setRegistrationStatus(String(body.id ?? ''), body.status);
    return ok ? json({ ok: true }) : json({ error: 'Niet gevonden.' }, 404);
  },

  async 'test-mail'(_body, req) {
    const to = process.env.NOTIFY_EMAIL;
    if (!mailConfigured() || !to) return json({ error: 'Mail is nog niet ingesteld (RESEND_API_KEY, MAIL_FROM en NOTIFY_EMAIL).' }, 400);
    const ok = await sendMail({
      to,
      subject: '[Beestig] Testmail',
      text: `Als je dit leest, werken de mails van de site.\n\nBeheer: ${siteUrl(req)}/admin`,
    });
    return ok ? json({ ok: true, to }) : json({ error: 'Versturen mislukt, kijk de logs na in Vercel.' }, 502);
  },
};
