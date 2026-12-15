/*
 * Eenmalige updates van de live inhoud. Elke update draait in de database maar één keer:
 * daarna staat zijn id in de tabel "updates" en slaat hij zichzelf over. Zo overschrijven
 * ze nooit wat later in /admin is aangepast.
 */

const q = (value) => `'${String(value).replace(/'/g, "''")}'`;

/** Programma volgens de planning van 15/12/2026 (Programma › kolom Tent). */
export const PROGRAMMA_15_12 = {
  days: [
    { day: '2026-12-18', title: 'De wArmste Après-Ski', foot: 'Muziek tot 24 uur' },
    { day: '2026-12-19', title: 'De wArmste Party', foot: 'Muziek tot 23 uur' },
    { day: '2026-12-20', title: 'Buurtfeest', foot: 'Muziek tot 22 uur' },
    { day: '2026-12-21', title: 'De wArmste Bingo', foot: 'Rustige achtergrondmuziek' },
    { day: '2026-12-22', title: 'De wArmste Quiz', foot: 'Rustige achtergrondmuziek' },
  ],
  items: [
    // vrijdag 18/12
    { id: 'vr-afterwork', day: '2026-12-18', starts: '16:00', ends: '', title: 'Afterwork in de Beestig Wünderbar', description: 'We trappen af met onze partners en sponsors.', sort: 10 },
    { id: 'vr-verzoek', day: '2026-12-18', starts: '16:00', ends: '22:30', title: 'Verzoeknummertjes by Beestig Soundsystem', description: 'Met MC Stefaan De Winter. De DJ draait je verzoeknummertjes voor het goede doel.', link: 'project:verzoeknummer', linkLabel: 'Vraag er een aan', highlight: true, sort: 20 },
    { id: 'vr-blackfrank', day: '2026-12-18', starts: '22:30', ends: '24:00', title: 'Black Frank', description: '', sort: 30 },
    // zaterdag 19/12
    { id: 'za-brunch', day: '2026-12-19', starts: '11:00', ends: '14:00', title: 'Kerstbrunch voor de buurt', description: 'Gratis, voor buren. Inschrijven tot 16 december.', link: 'form:brunch', linkLabel: 'Schrijf je in', sort: 10 },
    { id: 'za-openair', day: '2026-12-19', starts: '16:00', ends: '18:00', title: 'Charlatan met John Terras Soundsystem', description: 'De wArmste Party gaat van start.', highlight: true, sort: 20 },
    { id: 'za-amigo', day: '2026-12-19', starts: '18:00', ends: '20:00', title: 'Amigo Amigo met Jensen', description: '', sort: 30 },
    { id: 'za-kanon', day: '2026-12-19', starts: '20:00', ends: '22:00', title: "'t Kanon met Thang", description: '', sort: 40 },
    { id: 'za-beestig', day: '2026-12-19', starts: '22:00', ends: '23:00', title: 'Beestig Soundsystem', description: '', sort: 50 },
    // zondag 20/12
    { id: 'zo-apero', day: '2026-12-20', starts: '11:00', ends: '', title: 'Winter-apéro', description: 'Familiedag: de hele buurt is welkom.', sort: 10 },
    { id: 'zo-kerstman', day: '2026-12-20', starts: '13:00', ends: '', title: 'De kerstman komt op bezoek', description: '', sort: 20 },
    { id: 'zo-bazaar', day: '2026-12-20', starts: '14:00', ends: '', title: 'Toverstafworkshop en grime', description: 'Voor de kleintjes.', sort: 30 },
    { id: 'zo-disco', day: '2026-12-20', starts: '15:00', ends: '', title: 'Kinderdisco', description: '', sort: 40 },
    { id: 'zo-romain', day: '2026-12-20', starts: '15:00', ends: '', title: 'Romain op Rollen', description: '', sort: 45 },
    { id: 'zo-bands', day: '2026-12-20', starts: '18:00', ends: '22:00', title: 'De wArmste bands', description: 'Marthe De Leeneer (18 u), Indalo (19.30 u) en Mazeys (21 u).', highlight: true, sort: 50 },
    // maandag 21/12
    { id: 'ma-soep', day: '2026-12-21', starts: '11:00', ends: '', title: 'Warmste soepverdeling', description: 'Tegen vrije bijdrage. Iedereen is welkom.', link: 'project:soepverdeling', linkLabel: 'Geef voor de soep', sort: 5 },
    { id: 'ma-markt', day: '2026-12-21', starts: '12:00', ends: '17:00', title: 'Makersmarkt: koop je cadeaus voor kerst', description: 'Lokale makers verkopen hun werk.', link: 'form:makers', linkLabel: 'Standje aanvragen', sort: 10 },
    { id: 'ma-bingo', day: '2026-12-21', starts: '19:00', ends: '22:00', title: 'Xmas Bingo', description: 'Met Frank Boeckx & more. Pauze met ODO (20.15 – 20.45 u).', link: 'form:bingo', linkLabel: 'Schrijf je in', highlight: true, sort: 30 },
    // dinsdag 22/12
    { id: 'di-soep', day: '2026-12-22', starts: '11:00', ends: '', title: 'Warmste soepverdeling', description: 'Tegen vrije bijdrage. Iedereen is welkom.', link: 'project:soepverdeling', linkLabel: 'Geef voor de soep', sort: 5 },
    { id: 'di-markt', day: '2026-12-22', starts: '12:00', ends: '17:00', title: 'Closet sale: verkoop uit je eigen kast', description: '', link: 'form:makers', linkLabel: 'Standje aanvragen', sort: 10 },
    { id: 'di-reno', day: '2026-12-22', starts: 'Overdag', ends: '', title: 'Reno presents', description: 'Penaltycup, zeefdrukstand, infostand en tombola.', sort: 12 },
    { id: 'di-podium', day: '2026-12-22', starts: '15:00', ends: '', title: 'Podium met muziek en gedichten', description: '', sort: 14 },
    { id: 'di-theater', day: '2026-12-22', starts: '17:15', ends: '', title: 'Theatervoorstelling van Jordy', description: '', sort: 16 },
    { id: 'di-woondebat', day: '2026-12-22', starts: '18:00', ends: '', title: 'Het grote Woondebat', description: '', sort: 18 },
    { id: 'di-quiz', day: '2026-12-22', starts: '19:00', ends: '22:00', title: 'Quizmas: de Beestige Quiz', description: 'Aanmelden vanaf 18 u. Muziekronde door Orson Claeys, jury: De recensent van Gent. Pauze met Sioen (20.15 – 20.45 u).', link: 'form:quiz', linkLabel: 'Schrijf je ploeg in', highlight: true, sort: 20 },
  ],
};

/** Opbrengst van de kerstboomverkoop van Frederik Sioen, als kassa-lijn bij die actie. */
export const KERSTBOOMPKES_KASSA = {
  id: 'kassa_kerstboompkes_sioen',
  projectSlug: 'kerstboompkes-van-bekende-gentenaars',
  amountCents: 946805,
  name: 'Kerstboompkes van bekende Gentenaars (Frederik Sioen)',
};

function programmaStatements({ days, items }) {
  const dayRows = days.map((d) => `update program_days set title = ${q(d.title)}, foot = ${q(d.foot)} where day = ${q(d.day)};`);
  const itemRows = items.map(
    (i) =>
      `insert into program_items (id, day, starts, ends, title, description, link, link_label, highlight, sort) values (${[
        q(i.id), q(i.day), q(i.starts), q(i.ends), q(i.title), q(i.description || ''), q(i.link || ''), q(i.linkLabel || ''), i.highlight ? 'true' : 'false', Number(i.sort),
      ].join(', ')}) on conflict (id) do update set day = excluded.day, starts = excluded.starts, ends = excluded.ends, title = excluded.title, description = excluded.description, link = excluded.link, link_label = excluded.link_label, highlight = excluded.highlight, sort = excluded.sort;`,
  );
  return [...dayRows, ...itemRows];
}

function kassaStatement(k) {
  return `insert into donations (id, project_slug, amount_cents, name, source) values (${q(k.id)}, ${q(k.projectSlug)}, ${Number(k.amountCents)}, ${q(k.name)}, 'kassa') on conflict (id) do nothing;`;
}

/** Eén update als één DO-blok: alleen uitvoeren als zijn id nog niet in "updates" staat. */
export function onceBlock(id, statements) {
  return `do $update$ begin
  if not exists (select 1 from updates where id = ${q(id)}) then
    ${statements.join('\n    ')}
    insert into updates (id) values (${q(id)}) on conflict (id) do nothing;
  end if;
end $update$`;
}

export const UPDATES = [
  `create table if not exists updates (id text primary key, applied_at timestamptz not null default now())`,
  onceBlock('2026-12-15-programma', programmaStatements(PROGRAMMA_15_12)),
  onceBlock('2026-12-15-kassa-kerstboompkes', [kassaStatement(KERSTBOOMPKES_KASSA)]),
];
