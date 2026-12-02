import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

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

export const euro = (cents) =>
  new Intl.NumberFormat('nl-BE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: cents % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(cents / 100);

/** "12,50" · "1.250" · "12.5" · 12.5 → centen (NaN als het geen bedrag is). */
export function eurosToCents(value) {
  if (typeof value === 'number') return Math.round(value * 100);
  let s = String(value ?? '').trim().replace(/[\s€]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d+(\.\d+)?$/.test(s) ? Math.round(parseFloat(s) * 100) : NaN;
}

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const isEmail = (value) => typeof value === 'string' && value.length <= 200 && EMAIL.test(value);
export const normalizeEmail = (value) => clean(value, 200).toLowerCase();

export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const sha256 = (value) => createHash('sha256').update(value).digest('hex');
export const newId = () => crypto.randomUUID();

/** Vergelijkt twee geheimen in constante tijd (ook bij verschillende lengte). */
export function sameSecret(a, b) {
  return timingSafeEqual(createHash('sha256').update(String(a)).digest(), createHash('sha256').update(String(b)).digest());
}

/** Links in vrije tekst (spam op de warme muur of het LED-scherm) weigeren we. */
export const containsLink = (text) => /(https?:\/\/|www\.|\b[a-z0-9-]+\.(be|com|nl|net|org|eu|io|gent|xyz|ru|info)\b)/i.test(text);

export const TIME = /^([01]\d|2[0-4]):[0-5]\d$/;
export const DATE = /^\d{4}-\d{2}-\d{2}$/;
