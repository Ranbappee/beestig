import { neon } from '@neondatabase/serverless';

// De tabellen worden bij de eerste query aangemaakt. De seed overschrijft niets:
// acties aanpassen, afsluiten of toevoegen doe je via /admin.
const SCHEMA = [
  `create table if not exists projects (
     slug text primary key,
     name text not null,
     description text not null default '',
     sort int not null default 100,
     active boolean not null default true,
     owner_name text,
     owner_email text,
     created_at timestamptz not null default now()
   )`,
  `create table if not exists donations (
     id text primary key,
     project_slug text not null,
     amount_cents int not null check (amount_cents > 0),
     name text,
     message text,
     email text,
     source text not null default 'online',
     created_at timestamptz not null default now()
   )`,
  `create table if not exists registrations (
     id text primary key,
     kind text not null,
     name text,
     email text,
     people int,
     data jsonb not null default '{}',
     status text not null default 'nieuw',
     created_at timestamptz not null default now()
   )`,
  `insert into projects (slug, name, description, sort) values
     ('warme-pot', 'De Warme Pot', 'De algemene pot. Wordt verdeeld over Gent Samen Solidair, Exit vzw, Reno vzw en Hospitality Hotel.', 0),
     ('verzoeknummer', 'Verzoeknummertje', 'Zet je nummer in je boodschap. We geven het door aan de DJ of de radio van de dag.', 10),
     ('soepverdeling', 'Warmste soepverdeling', 'Je vrije bijdrage voor de soep van maandag 21 december.', 20),
     ('kerstbrunch', 'Kerstbrunch voor de buurt', 'Je vrije bijdrage voor de brunch van zaterdag 19 december.', 30)
   on conflict (slug) do nothing`,
];

let sql;
let ready;

async function query(text, params = []) {
  if (!sql) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL ontbreekt');
    sql = neon(process.env.DATABASE_URL);
  }
  ready ??= (async () => {
    for (const statement of SCHEMA) await sql.query(statement);
  })().catch((error) => {
    ready = null;
    throw error;
  });
  await ready;
  return sql.query(text, params);
}

const projectTotals = (where) =>
  query(`select p.slug, p.name, p.description, p.sort, p.active, p.owner_name, p.owner_email,
                coalesce(sum(d.amount_cents), 0)::int as total_cents,
                (count(d.id) filter (where d.source = 'online'))::int as count
         from projects p left join donations d on d.project_slug = p.slug
         ${where}
         group by p.slug order by p.sort, p.name`);

const toProject = (p, withOwner = false) => ({
  slug: p.slug,
  name: p.name,
  description: p.description,
  sort: p.sort,
  active: p.active,
  totalCents: p.total_cents,
  count: p.count,
  ...(withOwner ? { ownerName: p.owner_name, ownerEmail: p.owner_email } : { ownerName: p.owner_name }),
});

export function activeProjects() {
  return query('select slug, name, description from projects where active order by sort, name');
}

export async function getProject(slug) {
  const [row] = await query('select slug, name, description, active, owner_name, owner_email from projects where slug = $1', [slug]);
  return row ?? null;
}

/** Idempotent: Stripe stuurt een webhook soms meer dan eens. Geeft true als de gift nieuw is. */
export async function recordDonation({ id, projectSlug, amountCents, name, message, email, source = 'online' }) {
  const rows = await query(
    `insert into donations (id, project_slug, amount_cents, name, message, email, source)
     values ($1, $2, $3, $4, $5, $6, $7) on conflict (id) do nothing returning id`,
    [id, projectSlug, amountCents, name || null, message || null, email || null, source],
  );
  return rows.length > 0;
}

/** Publiek: teller, totalen per actie en de warme muur (alleen online giften, nooit e-mailadressen). */
export async function summary(projectSlug = null) {
  const [[totals], projects, recent] = await Promise.all([
    query(`select coalesce(sum(amount_cents), 0)::int as total_cents,
                  (count(*) filter (where source = 'online'))::int as count
           from donations`),
    projectTotals('where p.active'),
    query(
      `select d.name, d.message, d.amount_cents, p.name as project, d.created_at
       from donations d left join projects p on p.slug = d.project_slug
       where d.source = 'online' and ($1::text is null or d.project_slug = $1)
       order by d.created_at desc limit 12`,
      [projectSlug],
    ),
  ]);
  return {
    totalCents: totals.total_cents,
    count: totals.count,
    projects: projects.map((p) => toProject(p)),
    recent: recent.map((r) => ({
      name: r.name,
      message: r.message,
      amountCents: r.amount_cents,
      project: r.project,
      createdAt: r.created_at,
    })),
  };
}

export async function insertRegistration(kind, data) {
  const id = crypto.randomUUID();
  await query(
    `insert into registrations (id, kind, name, email, people, data) values ($1, $2, $3, $4, $5, $6)`,
    [id, kind, data.name ?? null, data.email ?? null, data.people ?? null, JSON.stringify(data)],
  );
  return id;
}

/* ---------- beheer ---------- */

export async function adminData() {
  const [[totals], projects, donations, registrations] = await Promise.all([
    query(`select coalesce(sum(amount_cents), 0)::int as total_cents,
                  coalesce(sum(amount_cents) filter (where source = 'online'), 0)::int as online_cents,
                  coalesce(sum(amount_cents) filter (where source = 'kassa'), 0)::int as kassa_cents,
                  (count(*) filter (where source = 'online'))::int as online_count
           from donations`),
    projectTotals(''),
    query(`select id, project_slug, amount_cents, name, message, email, source, created_at
           from donations order by created_at desc limit 2000`),
    query(`select id, kind, name, email, people, data, status, created_at
           from registrations order by created_at desc limit 5000`),
  ]);
  return {
    totalCents: totals.total_cents,
    onlineCents: totals.online_cents,
    kassaCents: totals.kassa_cents,
    onlineCount: totals.online_count,
    projects: projects.map((p) => toProject(p, true)),
    donations: donations.map((d) => ({
      id: d.id,
      project: d.project_slug,
      amountCents: d.amount_cents,
      name: d.name,
      message: d.message,
      email: d.email,
      source: d.source,
      createdAt: d.created_at,
    })),
    registrations: registrations.map((r) => ({
      id: r.id,
      kind: r.kind,
      name: r.name,
      email: r.email,
      people: r.people,
      data: r.data,
      status: r.status,
      createdAt: r.created_at,
    })),
  };
}

export async function deleteKassa(id) {
  const rows = await query(`delete from donations where id = $1 and source = 'kassa' returning id`, [id]);
  return rows.length > 0;
}

export async function setRegistrationStatus(id, status) {
  const rows = await query(`update registrations set status = $2 where id = $1 returning id`, [id, status]);
  return rows.length > 0;
}

export async function getRegistration(id) {
  const [row] = await query('select id, kind, name, email, data, status from registrations where id = $1', [id]);
  return row ?? null;
}

/** Nieuwe actie. Geeft false als de slug al bestaat. */
export async function insertProject({ slug, name, description, sort = 100, active = true, ownerName = null, ownerEmail = null }) {
  const rows = await query(
    `insert into projects (slug, name, description, sort, active, owner_name, owner_email)
     values ($1, $2, $3, $4, $5, $6, $7) on conflict (slug) do nothing returning slug`,
    [slug, name, description, sort, active, ownerName, ownerEmail],
  );
  return rows.length > 0;
}

export async function updateProject({ slug, name, description, sort, active }) {
  const rows = await query(
    `update projects set name = $2, description = $3, sort = $4, active = $5 where slug = $1 returning slug`,
    [slug, name, description, sort, active],
  );
  return rows.length > 0;
}
