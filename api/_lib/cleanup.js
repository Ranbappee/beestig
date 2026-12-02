import { query } from './db.js';
import { flushOutbox, mailConfigured } from './mail.js';

/** Na de evaluatie (eind maart 2027) wissen we de inschrijvingen, zoals de privacyverklaring belooft. */
export const RETENTION_UNTIL = new Date('2027-04-01T00:00:00+02:00');

/** Welke opruimstappen vandaag aan de beurt zijn (puur, testbaar). */
export function cleanupPlan(now = new Date()) {
  return { expired: true, retention: now >= RETENTION_UNTIL };
}

/**
 * Dagelijkse opruiming (Vercel cron): verlopen inloglinks en oude rate-limit-tellers, en vanaf
 * april 2027 de inschrijvingen en shifts. Sponsorgegevens blijven voor de boekhouding; giften
 * en acties ook (zonder inschrijvingsdetails).
 */
export async function runCleanup(now = new Date()) {
  const plan = cleanupPlan(now);
  const out = {};
  out.loginTokens = (await query(`delete from login_tokens where expires_at < now() - interval '1 day' returning token_hash`)).length;
  out.throttle = (await query(`delete from throttle where reset_at < now() - interval '1 day' returning key`)).length;
  if (mailConfigured()) out.mail = await flushOutbox();
  out.sentMails = (await query(`delete from mail_outbox where sent_at < now() - interval '30 days' returning id`)).length;
  if (plan.retention) {
    out.mailOutbox = (await query(`delete from mail_outbox returning id`)).length;
    out.registrations = (await query(`delete from registrations where kind <> 'sponsor' returning id`)).length;
    out.shiftSignups = (await query(`delete from shift_signups returning id`)).length;
  }
  return out;
}
