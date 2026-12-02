import Stripe from 'stripe';

export const GOAL_CENTS = 1_500_000;
export const MIN_CENTS = 200;
export const MAX_CENTS = 1_000_000;

/** Tekst van buiten: geen stuurtekens, getrimd en ingekort. Newlines mogen als multiline. */
export function clean(value, max, multiline = false) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const pattern = multiline ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g;
  return String(value).replace(pattern, ' ').trim().slice(0, max);
}

/** "Taarten van Veerle!" → "taarten-van-veerle" */
export function slugify(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/, '');
}

/** Valideert wat de browser stuurt: { error } of een nette gift. */
export function parseDonation(body, projectSlugs) {
  const amountCents = Number(body?.amountCents);
  if (!Number.isInteger(amountCents) || amountCents < MIN_CENTS || amountCents > MAX_CENTS) {
    return { error: 'Kies een bedrag tussen € 2 en € 10.000.' };
  }
  const projectSlug = typeof body.project === 'string' ? body.project : '';
  if (!projectSlugs.includes(projectSlug)) return { error: 'Kies waarvoor je geeft.' };
  return { amountCents, projectSlug, name: clean(body.name, 60), message: clean(body.message, 140) };
}

let stripe;
export function getStripe() {
  stripe ??= process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;
  return stripe;
}

export function siteUrl(req) {
  return (process.env.SITE_URL || new URL(req.url).origin).replace(/\/$/, '');
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

export const euro = (cents) =>
  new Intl.NumberFormat('nl-BE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: cents % 100 ? 2 : 0,
  }).format(cents / 100);
