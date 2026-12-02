import { query } from './db.js';
import { newsletterMail, sendBatch, sendMail, subscribeConfirm } from './mail.js';
import { clean, isEmail, newId, normalizeEmail, randomToken } from './util.js';

/*
 * Nieuwsbrief met dubbele opt-in: wie zich inschrijft, krijgt eerst een bevestigingslink.
 * Elke mail heeft een persoonlijke uitschrijflink (ook als één-klik-uitschrijven voor Gmail).
 * Wie ingelogd is (e-mail al bewezen), mag meteen bevestigd worden.
 */

export async function subscribe({ email, name = null, source = 'site', site, confirmed = false }) {
  const address = normalizeEmail(email);
  if (!isEmail(address)) return { error: 'Dat e-mailadres lijkt niet te kloppen.' };
  const [row] = await query(
    `insert into subscribers (email, name, status, token, source, confirmed_at)
     values ($1, $2, $3, $4, $5, case when $3 = 'confirmed' then now() end)
     on conflict (email) do update set
       name = coalesce(excluded.name, subscribers.name),
       status = case when subscribers.status = 'confirmed' or excluded.status = 'confirmed' then 'confirmed' else 'pending' end,
       confirmed_at = case when subscribers.status = 'confirmed' then subscribers.confirmed_at
                           when excluded.status = 'confirmed' then now() else null end,
       unsubscribed_at = case when subscribers.status = 'confirmed' then subscribers.unsubscribed_at else null end
     returning status, token`,
    [address, clean(name, 80) || null, confirmed ? 'confirmed' : 'pending', randomToken(24), source],
  );
  if (row.status === 'confirmed') return { status: 'confirmed' };
  const mailed = await sendMail({ to: address, ...subscribeConfirm({ link: `${site}/api/newsletter?confirm=${row.token}`, site }) });
  return { status: 'pending', mailed };
}

export async function confirmSubscription(token) {
  const rows = await query(
    `update subscribers set status = 'confirmed', confirmed_at = coalesce(confirmed_at, now()), unsubscribed_at = null
     where token = $1 returning email`,
    [String(token)],
  );
  return rows.length > 0;
}

export async function unsubscribe(token) {
  const rows = await query(`update subscribers set status = 'unsubscribed', unsubscribed_at = now() where token = $1 returning email`, [String(token)]);
  return rows.length > 0;
}

export async function unsubscribeEmail(email) {
  await query(`update subscribers set status = 'unsubscribed', unsubscribed_at = now() where email = $1`, [normalizeEmail(email)]);
}

export async function subscriberStatus(email) {
  const [row] = await query('select status from subscribers where email = $1', [normalizeEmail(email)]);
  return row?.status ?? null;
}

export async function listSubscribers() {
  return query('select email, name, status, source, created_at, confirmed_at, unsubscribed_at from subscribers order by created_at desc');
}

export async function subscriberCounts() {
  const rows = await query('select status, count(*)::int as count from subscribers group by status');
  return Object.fromEntries(rows.map((r) => [r.status, r.count]));
}

/* ---------- berichten (nieuws op de site en inhoud van de nieuwsbrief) ---------- */

export function parsePost(body) {
  const title = clean(body.title, 120);
  const text = clean(body.body, 8000, true);
  if (title.length < 3) return { error: 'Geef het bericht een titel.' };
  if (!text) return { error: 'Het bericht is leeg.' };
  return { post: { title, body: text, published: body.published === true } };
}

export async function listPosts({ publishedOnly = false } = {}) {
  const rows = await query(
    `select id, title, body, published, created_at, published_at, sent_at, sent_count from posts
     where ($1::boolean is false or published) order by coalesce(published_at, created_at) desc`,
    [publishedOnly],
  );
  return rows.map((p) => ({
    id: p.id,
    title: p.title,
    body: p.body,
    published: p.published,
    createdAt: p.created_at,
    publishedAt: p.published_at,
    sentAt: p.sent_at,
    sentCount: p.sent_count,
  }));
}

export async function savePost(id, post) {
  if (id) {
    const rows = await query(
      `update posts set title = $2, body = $3, published = $4,
         published_at = case when $4 and published_at is null then now() else published_at end
       where id = $1 returning id`,
      [id, post.title, post.body, post.published],
    );
    return rows[0]?.id ?? null;
  }
  const postId = newId();
  await query(
    `insert into posts (id, title, body, published, published_at) values ($1, $2, $3, $4, case when $4 then now() end)`,
    [postId, post.title, post.body, post.published],
  );
  return postId;
}

export async function deletePost(id) {
  const rows = await query('delete from posts where id = $1 returning id', [id]);
  return rows.length > 0;
}

/**
 * Stuurt een bericht als nieuwsbrief naar alle bevestigde abonnees (of als test naar één adres).
 * Een bericht gaat maar één keer de deur uit, tenzij `again` gezet is.
 */
export async function sendPost(id, site, { testTo = null, again = false } = {}) {
  const [post] = await query('select id, title, body, sent_at from posts where id = $1', [id]);
  if (!post) return { error: 'Bericht niet gevonden.', status: 404 };
  if (testTo) {
    const ok = await sendMail({ to: testTo, ...newsletterMail({ post, site, unsubscribeUrl: `${site}/nieuws` }) }, { queue: false });
    return ok ? { sent: 1, test: true } : { error: 'Testmail niet verstuurd (mail ingesteld?).', status: 502 };
  }
  if (post.sent_at && !again) return { error: 'Dit bericht is al verstuurd.', status: 409 };

  const subscribers = await query(`select email, token from subscribers where status = 'confirmed' order by email`);
  const messages = subscribers.map((s) => {
    const unsubscribeUrl = `${site}/api/newsletter?unsubscribe=${s.token}`;
    return {
      to: s.email,
      ...newsletterMail({ post, site, unsubscribeUrl }),
      headers: { 'List-Unsubscribe': `<${unsubscribeUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    };
  });
  const sent = await sendBatch(messages);
  await query('update posts set sent_at = now(), sent_count = sent_count + $2 where id = $1', [id, sent]);
  return { sent, total: subscribers.length };
}
