import { query } from './db.js';

/**
 * Eenvoudige rate limit in Postgres: hoogstens `limit` keer per `windowSeconds` per sleutel.
 * Tegen spam en tegen het bestoken van iemands mailbox met login- of nieuwsbriefmails.
 */
export async function allow(key, limit, windowSeconds) {
  const [row] = await query(
    `insert into throttle (key, count, reset_at) values ($1, 1, now() + make_interval(secs => $2))
     on conflict (key) do update set
       count = case when throttle.reset_at < now() then 1 else throttle.count + 1 end,
       reset_at = case when throttle.reset_at < now() then now() + make_interval(secs => $2) else throttle.reset_at end
     returning count`,
    [key, windowSeconds],
  );
  // Af en toe opruimen, zodat de tabel klein blijft.
  if (Math.random() < 0.02) query(`delete from throttle where reset_at < now() - interval '1 day'`).catch(() => {});
  return row.count <= limit;
}

/** Alle sleutels moeten door; de eerste die blokkeert, telt. */
export async function allowAll(rules) {
  for (const [key, limit, windowSeconds] of rules) {
    if (!(await allow(key, limit, windowSeconds))) return false;
  }
  return true;
}
