import { query } from './db.js';
import { FORMS } from './forms.js';
import { clean, DATE, newId, TIME } from './util.js';

/* ---------- programma ---------- */

export async function programDays() {
  const [days, items] = await Promise.all([
    query('select day::text as day, title, subtitle, foot from program_days order by day'),
    query(`select id, day::text as day, starts, ends, title, description, link, link_label, highlight, sort
           from program_items order by day, sort, starts`),
  ]);
  return days.map((d) => ({
    ...d,
    items: items
      .filter((i) => i.day === d.day)
      .map((i) => ({ id: i.id, starts: i.starts, ends: i.ends, title: i.title, description: i.description, link: i.link, linkLabel: i.link_label, highlight: i.highlight, sort: i.sort })),
  }));
}

/**
 * Een link in het programma is een van:
 *  form:<soort>   → opent een inschrijfformulier (brunch, quiz, ...)
 *  project:<slug> → kiest die actie in het doneerformulier
 *  https://...    → externe link
 *  #anker of /pad → interne link
 */
export function validLink(link) {
  if (!link) return true;
  if (link.startsWith('form:')) return Object.hasOwn(FORMS, link.slice(5));
  if (link.startsWith('project:')) return /^[a-z0-9-]{1,48}$/.test(link.slice(8));
  if (/^https:\/\/[^\s"'<>]+$/.test(link)) return true;
  return /^[#/][^\s"'<>]*$/.test(link);
}

export function parseProgramItem(body) {
  const day = String(body.day ?? '');
  const starts = clean(body.starts, 20);
  const ends = clean(body.ends, 20);
  const title = clean(body.title, 80);
  const link = clean(body.link, 300);
  if (!DATE.test(day)) return { error: 'Kies een dag (JJJJ-MM-DD).' };
  if (!title) return { error: 'Geef het onderdeel een titel.' };
  if (ends && !TIME.test(ends)) return { error: 'Het einduur moet UU:MM zijn (of leeg).' };
  if (!validLink(link)) return { error: 'Ongeldige link. Gebruik form:brunch, project:verzoeknummer, https://... of #anker.' };
  return {
    item: {
      day,
      starts,
      ends,
      title,
      description: clean(body.description, 400, true),
      link,
      linkLabel: clean(body.linkLabel, 40) || (link ? 'Meer info' : ''),
      highlight: body.highlight === true,
      sort: Number.isInteger(Number(body.sort)) ? Number(body.sort) : 100,
    },
  };
}

export async function saveProgramItem(id, item) {
  const values = [item.day, item.starts, item.ends, item.title, item.description, item.link, item.linkLabel, item.highlight, item.sort];
  if (id) {
    const rows = await query(
      `update program_items set day = $2, starts = $3, ends = $4, title = $5, description = $6, link = $7, link_label = $8, highlight = $9, sort = $10
       where id = $1 returning id`,
      [id, ...values],
    );
    return rows[0]?.id ?? null;
  }
  const itemId = newId();
  await query(
    `insert into program_items (id, day, starts, ends, title, description, link, link_label, highlight, sort)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [itemId, ...values],
  );
  // Een nieuwe dag krijgt meteen een (lege) dagtitel, zodat hij op de site verschijnt.
  await query(`insert into program_days (day, title) values ($1, 'Programma') on conflict (day) do nothing`, [item.day]);
  return itemId;
}

export async function deleteProgramItem(id) {
  const rows = await query('delete from program_items where id = $1 returning id', [id]);
  return rows.length > 0;
}

export async function saveProgramDay(day, body) {
  if (!DATE.test(String(day))) return false;
  const title = clean(body.title, 80);
  if (!title) return false;
  await query(
    `insert into program_days (day, title, subtitle, foot) values ($1, $2, $3, $4)
     on conflict (day) do update set title = excluded.title, subtitle = excluded.subtitle, foot = excluded.foot`,
    [day, title, clean(body.subtitle, 120), clean(body.foot, 80)],
  );
  return true;
}

/* ---------- partners en sponsors ---------- */

export const TIERS = ['goud', 'zilver', 'brons', 'partner'];
const LOGO_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const MAX_LOGO_BYTES = 400 * 1024;

export async function listPartners({ activeOnly = true } = {}) {
  const rows = await query(
    `select id, name, tier, url, sort, active, logo is not null as has_logo, extract(epoch from updated_at)::bigint as version
     from partners where ($1::boolean is false or active)
     order by array_position(array['diamond','goud','zilver','brons','partner'], tier), sort, name`,
    [activeOnly],
  );
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    // Diamond bestaat niet meer (08/12): een oude Diamond-partner telt als Goud.
    tier: p.tier === 'diamond' ? 'goud' : p.tier,
    url: p.url,
    sort: p.sort,
    active: p.active,
    logoUrl: p.has_logo ? `/api/content?logo=${p.id}&v=${p.version}` : null,
  }));
}

/**
 * Logo's komen als data-URL uit het beheer en staan in de database (een handvol kleine
 * bestanden, geen opslagdienst nodig). Alleen PNG, JPG en WEBP: SVG kan scripts bevatten.
 */
export function parsePartner(body) {
  const name = clean(body.name, 80);
  const tier = TIERS.includes(body.tier) ? body.tier : 'partner';
  const url = clean(body.url, 300);
  if (!name) return { error: 'Geef de partner een naam.' };
  if (url && !/^https:\/\/[^\s"'<>]+$/.test(url)) return { error: 'De website moet met https:// beginnen.' };
  const partner = { name, tier, url, sort: Number.isInteger(Number(body.sort)) ? Number(body.sort) : 100, active: body.active !== false };
  if (body.logo) {
    const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(body.logo));
    if (!match) return { error: 'Logo moet een PNG, JPG of WEBP zijn.' };
    const bytes = Buffer.from(match[2], 'base64');
    if (bytes.length > MAX_LOGO_BYTES) return { error: 'Logo is te groot (max. 400 kB).' };
    partner.logo = match[2];
    partner.logoType = match[1];
  }
  return { partner };
}

export async function savePartner(id, partner) {
  const base = [partner.name, partner.tier, partner.url, partner.sort, partner.active];
  if (id) {
    const rows = partner.logo
      ? await query(
          `update partners set name = $2, tier = $3, url = $4, sort = $5, active = $6, logo = $7, logo_type = $8, updated_at = now() where id = $1 returning id`,
          [id, ...base, partner.logo, partner.logoType],
        )
      : await query(`update partners set name = $2, tier = $3, url = $4, sort = $5, active = $6, updated_at = now() where id = $1 returning id`, [id, ...base]);
    return rows[0]?.id ?? null;
  }
  const partnerId = newId();
  await query(`insert into partners (id, name, tier, url, sort, active, logo, logo_type) values ($1, $2, $3, $4, $5, $6, $7, $8)`, [
    partnerId,
    ...base,
    partner.logo ?? null,
    partner.logoType ?? null,
  ]);
  return partnerId;
}

export async function deletePartner(id) {
  const rows = await query('delete from partners where id = $1 returning id', [id]);
  return rows.length > 0;
}

export async function partnerLogo(id) {
  const [row] = await query('select logo, logo_type from partners where id = $1 and logo is not null', [id]);
  if (!row || !LOGO_TYPES[row.logo_type]) return null;
  return { bytes: Buffer.from(row.logo, 'base64'), type: row.logo_type };
}
