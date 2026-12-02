import { createHmac } from 'node:crypto';
import { query, transaction } from './db.js';
import { getCookie } from './http.js';
import { clean, newId, normalizeEmail, randomToken, sameSecret, sha256 } from './util.js';

/*
 * Accounts zonder wachtwoord: je vraagt een inloglink, die is 20 minuten geldig en werkt één keer.
 * De sessie is een ondertekende cookie (HMAC met SESSION_SECRET), 30 dagen geldig, HttpOnly,
 * Secure en SameSite=Lax (andere sites kunnen er dus geen POST mee doen).
 */
const COOKIE = '__Host-beestig';
const MAX_AGE = 30 * 24 * 3600;
const LOGIN_MINUTES = 20;

const secret = () => process.env.SESSION_SECRET || '';
export const accountsEnabled = () => secret().length >= 16;

export const adminEmails = () =>
  (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

const sign = (payload) => createHmac('sha256', secret()).update(payload).digest('base64url');

export function signSession(userId, now = Date.now()) {
  const payload = `${userId}.${Math.floor(now / 1000) + MAX_AGE}`;
  return `${payload}.${sign(payload)}`;
}

/** Geeft de user-id terug als de cookie echt en nog geldig is, anders null. */
export function verifySession(value, now = Date.now()) {
  if (!value || !accountsEnabled()) return null;
  const parts = value.split('.');
  if (parts.length !== 3) return null;
  const [id, exp, signature] = parts;
  if (!sameSecret(signature, sign(`${id}.${exp}`))) return null;
  if (!/^\d+$/.test(exp) || Number(exp) * 1000 < now) return null;
  return id;
}

export const sessionCookie = (value) => `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${MAX_AGE}`;
export const clearSessionCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export async function currentUser(req) {
  const id = verifySession(getCookie(req, COOKIE));
  if (!id) return null;
  const [user] = await query('select id, email, name, created_at from users where id = $1', [id]);
  if (!user) return null;
  return { id: user.id, email: user.email, name: user.name, createdAt: user.created_at, isAdmin: adminEmails().includes(user.email) };
}

export async function createLoginToken(email) {
  const token = randomToken(32);
  await query(`insert into login_tokens (token_hash, email, expires_at) values ($1, $2, now() + make_interval(mins => $3))`, [
    sha256(token),
    normalizeEmail(email),
    LOGIN_MINUTES,
  ]);
  return token;
}

/** Zet een geldige inloglink om in een gebruiker (wordt aangemaakt bij de eerste keer). */
export async function consumeLoginToken(token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
  const rows = await query(
    `update login_tokens set used_at = now() where token_hash = $1 and used_at is null and expires_at > now() returning email`,
    [sha256(token)],
  );
  if (!rows.length) return null;
  const [user] = await query(
    `insert into users (id, email, last_login_at) values ($1, $2, now())
     on conflict (email) do update set last_login_at = now() returning id, email, name`,
    [newId(), rows[0].email],
  );
  return user;
}

export async function updateUserName(id, name) {
  await query('update users set name = $2 where id = $1', [id, clean(name, 80) || null]);
}

/**
 * Account wissen (GDPR). Inschrijvingen, shifts, nieuwsbrief en loginlinks verdwijnen.
 * Giften blijven voor de boekhouding, maar zonder naam, e-mail of boodschap.
 */
export async function deleteAccount(user) {
  const email = normalizeEmail(user.email);
  await transaction([
    ['update donations set email = null, name = null, message = null where email = $1', [email]],
    ['delete from registrations where email = $1', [email]],
    ['delete from shift_signups where email = $1', [email]],
    ['delete from subscribers where email = $1', [email]],
    ['delete from login_tokens where email = $1', [email]],
    ['update projects set owner_email = null, owner_name = null where owner_email = $1', [email]],
    ['delete from users where id = $1', [user.id]],
  ]);
}

export async function countUsers() {
  const [row] = await query('select count(*)::int as count from users');
  return row.count;
}
