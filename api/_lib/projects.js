import { query } from './db.js';
import { actionOnline, sendMail } from './mail.js';
import { getRegistration, setRegistrationStatus } from './forms.js';
import { clean, containsLink, eurosToCents, normalizeEmail, slugify } from './util.js';

export async function listProjects() {
  const rows = await query(`select p.slug, p.name, p.description, p.sort, p.active, p.goal_cents, p.owner_name, p.owner_email,
       coalesce(sum(d.amount_cents - d.refunded_cents), 0)::int as total_cents,
       (count(d.id) filter (where d.source = 'online'))::int as count
     from projects p left join donations d on d.project_slug = p.slug
     group by p.slug order by p.sort, p.name`);
  return rows.map((p) => ({
    slug: p.slug,
    name: p.name,
    description: p.description,
    sort: p.sort,
    active: p.active,
    goalCents: p.goal_cents,
    ownerName: p.owner_name,
    ownerEmail: p.owner_email,
    totalCents: p.total_cents,
    count: p.count,
  }));
}

export async function getProject(slug) {
  const [row] = await query('select slug, name, description, active, goal_cents, owner_name, owner_email from projects where slug = $1', [slug]);
  return row ?? null;
}

export async function activeProjectSlugs() {
  const rows = await query('select slug, name from projects where active order by sort, name');
  return rows;
}

/** Validatie van de velden die bij een actie horen (beheer, MCP en de eigenaar zelf). */
export function parseProjectFields(body, { partial = false } = {}) {
  const out = {};
  if (!partial || body.name !== undefined) {
    out.name = clean(body.name, 60);
    if (out.name.length < 2) return { error: 'Geef de actie een naam.' };
  }
  if (!partial || body.description !== undefined) {
    out.description = clean(body.description, 500, true);
    if (containsLink(out.description)) return { error: 'Links zijn niet toegestaan in de uitleg.' };
  }
  if (body.goalEur !== undefined && body.goalEur !== null && body.goalEur !== '') {
    const cents = eurosToCents(body.goalEur);
    if (!Number.isInteger(cents) || cents < 0 || cents > 10_000_000) return { error: 'Ongeldig doelbedrag.' };
    out.goalCents = cents || null;
  } else if (body.goalEur === '' || body.goalEur === null) {
    out.goalCents = null;
  }
  if (body.sort !== undefined) out.sort = Number.isInteger(Number(body.sort)) ? Number(body.sort) : 100;
  if (body.active !== undefined) out.active = body.active !== false;
  return { fields: out };
}

/** Nieuwe actie; geeft de slug, of null als die naam al bestaat. */
export async function createProject({ name, description = '', sort = 100, active = true, goalCents = null, ownerName = null, ownerEmail = null }) {
  const slug = slugify(name);
  if (!slug) return null;
  const rows = await query(
    `insert into projects (slug, name, description, sort, active, goal_cents, owner_name, owner_email)
     values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict (slug) do nothing returning slug`,
    [slug, name, description, sort, active, goalCents, ownerName, ownerEmail ? normalizeEmail(ownerEmail) : null],
  );
  return rows[0]?.slug ?? null;
}

/** Past alleen de meegegeven velden aan. */
export async function updateProject(slug, fields) {
  const columns = { name: 'name', description: 'description', sort: 'sort', active: 'active', goalCents: 'goal_cents' };
  const sets = [];
  const params = [slug];
  for (const [key, column] of Object.entries(columns)) {
    if (fields[key] === undefined) continue;
    params.push(fields[key]);
    sets.push(`${column} = $${params.length}`);
  }
  if (!sets.length) return true;
  const rows = await query(`update projects set ${sets.join(', ')} where slug = $1 returning slug`, params);
  return rows.length > 0;
}

/** Een ingestuurde eigen actie online zetten en de indiener mailen. */
export async function approveAction(registrationId, site) {
  const registration = await getRegistration(registrationId);
  if (!registration || registration.kind !== 'actie') return { error: 'Inschrijving niet gevonden.', status: 404 };
  if (registration.status === 'online') return { error: 'Deze actie staat al online.', status: 409 };

  const { title, name, email, goal, where } = registration.data;
  const description = [registration.data.description, where ? `Waar en wanneer: ${where}` : ''].filter(Boolean).join('\n\n');
  const base = slugify(title) || 'actie';
  let slug = null;
  for (let n = 1; !slug && n <= 50; n++) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    const rows = await query(
      `insert into projects (slug, name, description, owner_name, owner_email, goal_cents)
       values ($1, $2, $3, $4, $5, $6) on conflict (slug) do nothing returning slug`,
      [candidate, title, description ?? '', name ?? null, email ? normalizeEmail(email) : null, goal ? eurosToCents(goal) || null : null],
    );
    slug = rows[0]?.slug ?? null;
  }
  if (!slug) return { error: 'Kon geen vrije link maken.', status: 409 };

  await setRegistrationStatus(registration.id, 'online');
  const mailed = await sendMail({ to: email, ...actionOnline({ ownerName: name, projectName: title, slug, site }) });
  return { slug, mailed };
}

export async function projectsOwnedBy(email) {
  const rows = await query(
    `select p.slug, p.name, p.description, p.active, p.goal_cents,
            coalesce(sum(d.amount_cents - d.refunded_cents), 0)::int as total_cents, count(d.id)::int as count
     from projects p left join donations d on d.project_slug = p.slug
     where p.owner_email = $1 group by p.slug order by p.created_at`,
    [normalizeEmail(email)],
  );
  return rows.map((p) => ({ slug: p.slug, name: p.name, description: p.description, active: p.active, goalCents: p.goal_cents, totalCents: p.total_cents, count: p.count }));
}
