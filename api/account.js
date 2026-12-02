import {
  accountsEnabled,
  clearSessionCookie,
  consumeLoginToken,
  createLoginToken,
  currentUser,
  deleteAccount,
  sessionCookie,
  signSession,
  updateUserName,
} from './_lib/accounts.js';
import { isJsonRequest } from './_lib/auth.js';
import { registrationsForEmail } from './_lib/forms.js';
import { donationsForEmail } from './_lib/gifts.js';
import { clientIp, json, readJson, siteUrl } from './_lib/http.js';
import { loginLink, sendMail } from './_lib/mail.js';
import { subscribe, subscriberStatus, unsubscribeEmail } from './_lib/newsletter.js';
import { parseProjectFields, projectsOwnedBy, updateProject } from './_lib/projects.js';
import { cancelOwnSignup, shiftsForEmail } from './_lib/shifts.js';
import { allowAll } from './_lib/throttle.js';
import { isEmail, normalizeEmail } from './_lib/util.js';

async function accountData(user) {
  const [donations, registrations, shifts, projects, newsletter] = await Promise.all([
    donationsForEmail(user.email),
    registrationsForEmail(user.email),
    shiftsForEmail(user.email),
    projectsOwnedBy(user.email),
    subscriberStatus(user.email),
  ]);
  return {
    user,
    donations: donations.map((d) => ({
      id: d.id,
      amountCents: d.amount_cents,
      refundedCents: d.refunded_cents,
      name: d.name,
      message: d.message,
      project: d.project,
      slug: d.slug,
      createdAt: d.created_at,
    })),
    registrations,
    shifts,
    projects,
    newsletter,
  };
}

/** GET /api/account → wie ben ik en wat heb ik gedaan (of 401). */
export async function GET(req) {
  const user = await currentUser(req);
  // ?me=1: alleen wie er ingelogd is (voor het menu op elke pagina); niet ingelogd is geen fout.
  if (new URL(req.url).searchParams.has('me')) return json({ user });
  // Niet ingelogd is geen fout: de pagina toont dan het inlogformulier.
  if (!user) return json({ user: null, accountsEnabled: accountsEnabled() });
  return json(await accountData(user));
}

/** POST /api/account { action, ... } */
export async function POST(req) {
  if (!isJsonRequest(req)) return json({ error: 'Verwacht JSON.' }, 415);
  if (!accountsEnabled()) return json({ error: 'Accounts zijn nog niet ingesteld.' }, 503);
  const body = (await readJson(req)) ?? {};
  const site = siteUrl(req);

  if (body.action === 'login') {
    const email = normalizeEmail(body.email);
    if (!isEmail(email)) return json({ error: 'Dat e-mailadres lijkt niet te kloppen.' }, 400);
    const ok = await allowAll([
      [`login:email:${email}`, 5, 900],
      [`login:ip:${clientIp(req)}`, 20, 900],
    ]);
    if (!ok) return json({ error: 'Te veel inlogpogingen. Probeer het over een kwartier opnieuw.' }, 429);
    const token = await createLoginToken(email);
    const link = `${site}/account?token=${token}`;
    const mailed = await sendMail({ to: email, ...loginLink({ link }) }, { queue: false });
    if (mailed) return json({ ok: true });
    // Alleen lokaal (nooit op Vercel): toon de link, zodat je zonder mailserver kan testen.
    if (!process.env.VERCEL) return json({ ok: true, devLink: link });
    return json({ error: 'Inloggen kan nog niet: de mails zijn nog niet ingesteld.' }, 503);
  }

  if (body.action === 'verify') {
    const user = await consumeLoginToken(body.token);
    if (!user) return json({ error: 'Deze inloglink is verlopen of al gebruikt. Vraag een nieuwe aan.' }, 400);
    return json({ ok: true }, 200, { 'set-cookie': sessionCookie(signSession(user.id)) });
  }

  if (body.action === 'logout') {
    return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie() });
  }

  const user = await currentUser(req);
  if (!user) return json({ error: 'Log opnieuw in.' }, 401);

  switch (body.action) {
    case 'profile': {
      await updateUserName(user.id, body.name);
      if (body.newsletter === true) await subscribe({ email: user.email, name: body.name, source: 'account', site, confirmed: true });
      if (body.newsletter === false) await unsubscribeEmail(user.email);
      return json(await accountData(await currentUser(req)));
    }
    case 'project': {
      const owned = await projectsOwnedBy(user.email);
      if (!owned.some((p) => p.slug === body.slug)) return json({ error: 'Dit is niet jouw actie.' }, 403);
      const parsed = parseProjectFields(body, { partial: true });
      if (parsed.error) return json({ error: parsed.error }, 400);
      // Eigenaars passen alleen naam, uitleg en doel aan; online of offline zetten doet het team.
      const { name, description, goalCents } = parsed.fields;
      await updateProject(body.slug, { name, description, goalCents });
      return json(await accountData(user));
    }
    case 'cancel-shift': {
      const ok = await cancelOwnSignup(String(body.id ?? ''), user.email);
      return ok ? json(await accountData(user)) : json({ error: 'Shift niet gevonden.' }, 404);
    }
    case 'export':
      return json(await accountData(user), 200, { 'content-disposition': 'attachment; filename="mijn-gegevens-beestig.json"' });
    case 'delete': {
      if (body.confirm !== 'WISSEN') return json({ error: 'Typ WISSEN om te bevestigen.' }, 400);
      await deleteAccount(user);
      return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie() });
    }
    default:
      return json({ error: 'Onbekende actie.' }, 400);
  }
}
