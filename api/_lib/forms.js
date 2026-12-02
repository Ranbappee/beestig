import { clean } from './donation.js';

/*
 * Alle inschrijfformulieren. De site bouwt de velden op uit deze lijst (GET /api/register),
 * de server valideert ermee (POST /api/register). Eén bron, dus nooit uit sync.
 * Tijden in Belgische tijd (+01:00 in december).
 */
const name = { label: 'Je naam', max: 80, required: true, autocomplete: 'name' };
const email = { label: 'E-mailadres', email: true, required: true, autocomplete: 'email' };
const phone = { label: 'Gsm-nummer', max: 30, autocomplete: 'tel', hint: 'Mag leeg blijven.' };
const neighbour = { label: 'Ik woon in de buurt van de Oude Beestenmarkt', checkbox: true, hint: 'Buren krijgen voorrang.' };

export const FORMS = {
  brunch: {
    title: 'Kerstbrunch voor de buurt',
    intro: 'Zaterdag 19 december, van 11 tot 14 uur, in de kerstserre. Vrije bijdrage voor het goede doel.',
    closes: '2026-12-16T23:59:59+01:00',
    confirmation: 'Je bent ingeschreven voor de kerstbrunch op zaterdag 19 december, van 11 tot 14 uur, in de kerstserre op de Oude Beestenmarkt. De brunch is met vrije bijdrage: wat je geeft, gaat naar het goede doel.',
    fields: {
      name,
      email,
      people: { label: 'Met hoeveel kom je?', int: [1, 10], required: true },
      street: { label: 'In welke straat woon je?', max: 80, hint: 'Zo weten we welke buren er komen. Mag leeg blijven.' },
      notes: { label: 'Dieetwensen of allergieën', max: 300, multiline: true },
    },
  },
  quiz: {
    title: 'Quizmas: de Beestige Quiz',
    intro: 'Dinsdag 22 december, van 19 tot 22 uur. De opbrengst van de inschrijvingen gaat naar het goede doel.',
    closes: '2026-12-22T16:00:00+01:00',
    confirmation: 'We hebben je ploeg genoteerd voor Quizmas op dinsdag 22 december om 19 uur. De plaatsen zijn beperkt en buren krijgen voorrang: we bevestigen je plaats en de prijs per ploeg per mail.',
    fields: {
      team: { label: 'Naam van je ploeg', max: 60, required: true },
      name,
      email,
      people: { label: 'Aantal spelers', int: [1, 8], required: true },
      neighbour,
    },
  },
  bingo: {
    title: 'Xmas Bingo',
    intro: 'Maandag 21 december, van 19 tot 22 uur. De opbrengst van de kaarten gaat naar het goede doel.',
    closes: '2026-12-21T16:00:00+01:00',
    confirmation: 'We hebben je genoteerd voor de Xmas Bingo op maandag 21 december om 19 uur. De plaatsen zijn beperkt en buren krijgen voorrang: we bevestigen je plaats per mail.',
    fields: {
      name,
      email,
      people: { label: 'Met hoeveel kom je?', int: [1, 8], required: true },
      neighbour,
    },
  },
  makers: {
    title: 'Standje op de makersmarkt',
    intro: 'Maak je zelf iets moois? Op zondag 20 en dinsdag 22 december is er een makersmarkt en winterbazaar in de serre.',
    closes: '2026-12-19T23:59:59+01:00',
    confirmation: 'Bedankt voor je aanvraag voor de makersmarkt. We bekijken alle aanvragen en nemen contact met je op over een plekje.',
    fields: {
      name,
      email,
      phone,
      craft: { label: 'Wat maak of verkoop je?', max: 400, required: true, multiline: true },
      link: { label: 'Website of Instagram', max: 200, hint: 'Mag leeg blijven.' },
      day: { label: 'Welke dag?', choice: ['Zondag 20 december', 'Dinsdag 22 december', 'Allebei'], required: true },
    },
  },
  vrijwilliger: {
    title: 'Word vrijwilliger',
    intro: 'Een uurtje achter de bar, soep scheppen, opbouwen of afbreken: elke hand helpt.',
    closes: '2026-12-22T12:00:00+01:00',
    confirmation: 'Wat fijn dat je wilt helpen! We nemen contact met je op met de praktische afspraken en het dienstrooster.',
    fields: {
      name,
      email,
      phone: { ...phone, hint: 'Handig om je snel te bereiken tijdens de vijf dagen.' },
      days: {
        label: 'Wanneer kan je?',
        multi: ['Opbouw (14–17 december)', 'Vr 18 december', 'Za 19 december', 'Zo 20 december', 'Ma 21 december', 'Di 22 december', 'Afbraak (23 december)'],
        required: true,
      },
      tasks: { label: 'Wat doe je graag?', multi: ['Bar', 'Soep en eten', 'Onthaal en donaties', 'Opbouw en afbraak', 'Opkuis', 'Kinderanimatie'] },
      notes: { label: 'Nog iets dat we moeten weten?', max: 300, multiline: true },
    },
  },
  actie: {
    title: 'Start je eigen actie',
    intro: 'Taarten bakken, een loopje, een veiling? Zet je eigen actie op. Je krijgt een eigen pagina met teller, en alles gaat naar het goede doel.',
    confirmation: 'Bedankt voor je actie! We bekijken ze zo snel mogelijk. Zodra ze online staat, krijg je een mail met de link naar je eigen pagina, die je kunt delen.',
    fields: {
      title: { label: 'Naam van je actie', max: 60, required: true, hint: 'Bijvoorbeeld: Taarten van Veerle' },
      name,
      email,
      description: { label: 'Wat ga je doen?', max: 500, required: true, multiline: true },
    },
  },
  sponsor: {
    title: 'Sponsor worden',
    intro: 'Zet je naam bij iets warms. Laat je gegevens achter, dan nemen we contact met je op.',
    confirmation: 'Bedankt voor je interesse om te sponsoren! We nemen snel contact met je op om alles af te spreken.',
    fields: {
      company: { label: 'Bedrijf of organisatie', max: 100, required: true, autocomplete: 'organization' },
      name,
      email,
      phone,
      pack: { label: 'Welk pakket?', choice: ['Beestig Brons (€ 500)', 'Beestig Zilver (€ 1.500)', 'Beestig Goud (€ 3.000)', 'Beestig Diamond (€ 5.000)', 'Weet ik nog niet'], required: true },
      notes: { label: 'Bericht', max: 500, multiline: true },
    },
  },
  contact: {
    title: 'Stel je vraag',
    intro: 'Een vraag als buur, als pers of gewoon uit nieuwsgierigheid? We antwoorden zo snel mogelijk.',
    confirmation: 'Bedankt voor je bericht. We antwoorden zo snel mogelijk.',
    fields: {
      name,
      email,
      topic: { label: 'Waarover gaat het?', choice: ['Ik ben een buur', 'Pers', 'Doneren', 'Iets anders'], required: true },
      message: { label: 'Je vraag', max: 1500, required: true, multiline: true },
    },
  },
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Valideert een inschrijving: { error } of { kind, data }. */
export function parseRegistration(body, now = new Date()) {
  const form = FORMS[body?.kind];
  if (!form) return { error: 'Dit formulier bestaat niet.' };
  if (form.closes && now > new Date(form.closes)) return { error: 'De inschrijvingen hiervoor zijn afgesloten.' };

  const data = {};
  for (const [key, field] of Object.entries(form.fields)) {
    const raw = body[key];

    if (field.checkbox) {
      data[key] = raw === true || raw === 'on' || raw === 'true';
      continue;
    }
    if (field.multi) {
      const picked = (Array.isArray(raw) ? raw : raw ? [raw] : []).filter((v) => field.multi.includes(v));
      if (field.required && picked.length === 0) return { error: `Kies minstens één optie bij "${field.label}".` };
      data[key] = [...new Set(picked)];
      continue;
    }

    const value = clean(raw, field.max ?? 200, field.multiline);
    if (!value) {
      if (field.required) return { error: `Vul "${field.label}" in.` };
      continue;
    }
    if (field.int) {
      const n = Number(value);
      const [min, max] = field.int;
      if (!Number.isInteger(n) || n < min || n > max) return { error: `"${field.label}" moet tussen ${min} en ${max} liggen.` };
      data[key] = n;
    } else if (field.email) {
      if (!EMAIL.test(value)) return { error: 'Dat e-mailadres lijkt niet te kloppen.' };
      data[key] = value.toLowerCase();
    } else if (field.choice) {
      if (!field.choice.includes(value)) return { error: `Kies een optie bij "${field.label}".` };
      data[key] = value;
    } else {
      data[key] = value;
    }
  }
  return { kind: body.kind, data };
}

/** Wat de browser nodig heeft om de formulieren te tonen. */
export function publicForms(now = new Date()) {
  return Object.fromEntries(
    Object.entries(FORMS).map(([kind, { title, intro, closes, confirmation, fields }]) => [
      kind,
      { title, intro, confirmation, closed: Boolean(closes && now > new Date(closes)), fields },
    ]),
  );
}

/** Leesbare samenvatting van een inschrijving, voor mails. */
export function describe(kind, data) {
  const form = FORMS[kind];
  return Object.entries(form.fields)
    .filter(([key]) => data[key] !== undefined && data[key] !== '' && !(Array.isArray(data[key]) && !data[key].length))
    .map(([key, field]) => {
      const value = data[key];
      const shown = Array.isArray(value) ? value.join(', ') : value === true ? 'ja' : value === false ? 'nee' : value;
      return `${field.label}: ${shown}`;
    })
    .join('\n');
}
