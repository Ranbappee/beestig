import { programDays } from './content.js';
import { listRegistrations, STATUSES } from './forms.js';
import { listDonations } from './gifts.js';
import { listPosts } from './newsletter.js';
import * as op from './operations.js';
import { listProjects } from './projects.js';
import { adminShifts } from './shifts.js';

/*
 * MCP-server (Model Context Protocol) voor Claude: het team kan de site beheren vanuit
 * Claude Code, Claude Desktop of een andere MCP-client. Transport: Streamable HTTP,
 * stateless, JSON-antwoorden. Alle schrijfacties gebruiken dezelfde code als /admin.
 */

export const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
export const SERVER_INFO = { name: 'beestig', title: 'Een Beestig Warme Winter', version: '1.0.0' };

const INSTRUCTIONS = `Beheer van "Een Beestig Warme Winter": een kerstserre op de Oude Beestenmarkt in Gent (18–22 december 2026) die € 15.000 inzamelt voor Gentse dak- en thuislozen.
- Bedragen geef je in euro (amount_eur), de server rekent ze om naar centen.
- Data zijn JJJJ-MM-DD, uren UU:MM, Belgische tijd.
- Vraag de gebruiker altijd eerst om bevestiging voor je een nieuwsbrief verstuurt, iets wist of een actie online zet.
- Persoonsgegevens (e-mailadressen) alleen opvragen als de taak dat echt nodig heeft.`;

const str = (description, extra = {}) => ({ type: 'string', description, ...extra });
const num = (description, extra = {}) => ({ type: 'number', description, ...extra });
const bool = (description) => ({ type: 'boolean', description });
const int = (description, extra = {}) => ({ type: 'integer', description, ...extra });
const schema = (properties = {}, required = []) => ({ type: 'object', properties, required, additionalProperties: false });

const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const DESTRUCTIVE = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false };

const withoutEmails = (rows, include) => (include ? rows : rows.map(({ email, ...rest }) => rest));

export const TOOLS = [
  {
    name: 'get_overview',
    title: 'Overzicht',
    description: 'Teller (totaal, online, kassa, percentage van € 15.000), inschrijvingen per soort, acties die op goedkeuring wachten, nieuwsbriefabonnees, wachtende mails (mailWaiting) en welke koppelingen ingesteld zijn.',
    inputSchema: schema(),
    annotations: READ,
    handler: () => op.overview(),
  },
  {
    name: 'list_donations',
    title: 'Giften',
    description: 'Laatste giften (online en kassa), nieuwste eerst. Bedragen in centen.',
    inputSchema: schema({
      limit: int('Hoeveel (standaard 50, max 500)', { minimum: 1, maximum: 500 }),
      project: str('Alleen voor deze actie (slug)'),
      source: str('online of kassa', { enum: ['online', 'kassa'] }),
      include_emails: bool('Ook e-mailadressen van gevers tonen'),
    }),
    annotations: READ,
    handler: async (a) => ({
      ok: true,
      donations: withoutEmails(await listDonations({ limit: Math.min(a.limit ?? 50, 500), projectSlug: a.project ?? null, source: a.source ?? null }), a.include_emails),
    }),
  },
  {
    name: 'list_registrations',
    title: 'Inschrijvingen',
    description: 'Inschrijvingen voor brunch, quiz, bingo, makersmarkt of closet sale, vrijwilligers, eigen acties, aanvragen om iets te doen op het plein, sponsors en contactberichten.',
    inputSchema: schema({
      kind: str('Soort', { enum: ['brunch', 'quiz', 'bingo', 'makers', 'vrijwilliger', 'actie', 'plein', 'sponsor', 'contact'] }),
      status: str('Status', { enum: STATUSES }),
      limit: int('Hoeveel (standaard 100, max 1000)', { minimum: 1, maximum: 1000 }),
      include_emails: bool('Ook e-mailadressen tonen'),
    }),
    annotations: READ,
    handler: async (a) => ({
      ok: true,
      registrations: withoutEmails(await listRegistrations({ kind: a.kind ?? null, status: a.status ?? null, limit: Math.min(a.limit ?? 100, 1000) }), a.include_emails),
    }),
  },
  {
    name: 'set_registration_status',
    title: 'Status van een inschrijving',
    description: 'Zet de status van een inschrijving (bv. bevestigd of wachtlijst voor de quiz). Een kerstbrunch op bevestigd zetten = goedgekeurd als buur: de buur krijgt dan een mail.',
    inputSchema: schema({ id: str('Id van de inschrijving'), status: str('Nieuwe status', { enum: STATUSES }) }, ['id', 'status']),
    annotations: WRITE,
    handler: (a, ctx) => op.setStatusOp(a, ctx.site),
  },
  {
    name: 'list_actions',
    title: 'Acties',
    description: 'Alle acties (de Warme Pot en eigen acties) met opgehaald bedrag, doel en of ze actief zijn.',
    inputSchema: schema(),
    annotations: READ,
    handler: async () => ({ ok: true, actions: (await listProjects()).map(({ ownerEmail, ...p }) => p) }),
  },
  {
    name: 'approve_action',
    title: 'Eigen actie online zetten',
    description: 'Zet een ingestuurde eigen actie online (eigen pagina /actie/<slug>) en mailt de indiener. Vraag eerst bevestiging.',
    inputSchema: schema({ registration_id: str('Id van de inschrijving (soort actie)') }, ['registration_id']),
    annotations: WRITE,
    handler: (a, ctx) => op.approveActionOp({ registrationId: a.registration_id }, ctx.site),
  },
  {
    name: 'save_action',
    title: 'Actie maken of aanpassen',
    description: 'Maak een nieuwe actie (zonder slug) of pas een bestaande aan (met slug).',
    inputSchema: schema({
      slug: str('Slug van een bestaande actie (leeg = nieuwe actie)'),
      name: str('Naam'),
      description: str('Uitleg'),
      goal_eur: num('Doelbedrag in euro (0 = geen doel)', { minimum: 0 }),
      active: bool('Zichtbaar en doneerbaar'),
      sort: int('Volgorde (lager = eerst)'),
    }),
    annotations: WRITE,
    handler: (a) => op.saveProjectOp({ slug: a.slug, name: a.name, description: a.description, goalEur: a.goal_eur, active: a.active, sort: a.sort }),
  },
  {
    name: 'add_cash_entry',
    title: 'Kassa ingeven',
    description: 'Voeg geld toe dat ter plekke binnenkwam (5% van bar en food, cash aan de bar, quiz, bingo, soep...). Telt mee op de teller.',
    inputSchema: schema(
      { label: str('Omschrijving, bv. "Bar 5% vrijdag"'), amount_eur: num('Bedrag in euro', { minimum: 0.01 }), project: str('Voor welke actie (slug, standaard warme-pot)') },
      ['label', 'amount_eur'],
    ),
    annotations: WRITE,
    handler: (a) => op.addCash({ label: a.label, amountCents: Math.round(Number(a.amount_eur) * 100), project: a.project ?? 'warme-pot' }),
  },
  {
    name: 'delete_cash_entry',
    title: 'Kassaregel wissen',
    description: 'Wis een kassaregel (alleen bron kassa). Vraag eerst bevestiging.',
    inputSchema: schema({ id: str('Id van de kassaregel') }, ['id']),
    annotations: DESTRUCTIVE,
    handler: (a) => op.deleteCash(a),
  },
  {
    name: 'hide_donation_message',
    title: 'Gift verbergen op de muur',
    description: 'Verberg (of toon opnieuw) een gift op de warme muur en het LED-scherm, bv. bij een ongepaste boodschap. Het bedrag blijft meetellen.',
    inputSchema: schema({ id: str('Id van de gift'), hidden: bool('true = verbergen') }, ['id', 'hidden']),
    annotations: WRITE,
    handler: (a) => op.hideDonation(a),
  },
  {
    name: 'get_program',
    title: 'Programma',
    description: 'Het programma per dag met alle onderdelen (id, uren, titel, uitleg, link).',
    inputSchema: schema(),
    annotations: READ,
    handler: async () => ({ ok: true, days: await programDays() }),
  },
  {
    name: 'save_program_item',
    title: 'Programmaonderdeel maken of aanpassen',
    description: 'Maak of wijzig een onderdeel van het programma. Link: form:brunch|quiz|bingo|makers|vrijwilliger|actie|plein|sponsor|contact, project:<slug>, https://... of #anker.',
    inputSchema: schema(
      {
        id: str('Id van een bestaand onderdeel (leeg = nieuw)'),
        day: str('Dag, JJJJ-MM-DD'),
        starts: str('Beginuur UU:MM of tekst zoals "Overdag"'),
        ends: str('Einduur UU:MM (mag leeg)'),
        title: str('Titel'),
        description: str('Uitleg'),
        link: str('Link (zie beschrijving)'),
        link_label: str('Tekst van de link'),
        highlight: bool('Extra in de verf zetten'),
        sort: int('Volgorde binnen de dag'),
      },
      ['day', 'title'],
    ),
    annotations: WRITE,
    handler: (a) => op.saveProgramItemOp({ ...a, linkLabel: a.link_label }),
  },
  {
    name: 'delete_program_item',
    title: 'Programmaonderdeel wissen',
    description: 'Wis een onderdeel uit het programma. Vraag eerst bevestiging.',
    inputSchema: schema({ id: str('Id van het onderdeel') }, ['id']),
    annotations: DESTRUCTIVE,
    handler: (a) => op.deleteProgramItemOp(a),
  },
  {
    name: 'save_program_day',
    title: 'Dag van het programma',
    description: 'Zet de titel (thema), ondertitel en voetnoot (bv. "Muziek tot 23 uur") van een dag.',
    inputSchema: schema({ day: str('Dag, JJJJ-MM-DD'), title: str('Titel'), subtitle: str('Ondertitel'), foot: str('Voetnoot') }, ['day', 'title']),
    annotations: WRITE,
    handler: (a) => op.saveProgramDayOp(a),
  },
  {
    name: 'list_posts',
    title: 'Berichten',
    description: 'Nieuwsberichten (gepubliceerd of concept) en of ze al als nieuwsbrief verstuurd zijn.',
    inputSchema: schema(),
    annotations: READ,
    handler: async () => ({ ok: true, posts: await listPosts() }),
  },
  {
    name: 'save_post',
    title: 'Bericht schrijven',
    description: 'Maak of wijzig een nieuwsbericht. published=true zet het op de site. Platte tekst; lege regel = nieuwe alinea.',
    inputSchema: schema({ id: str('Id van een bestaand bericht (leeg = nieuw)'), title: str('Titel'), body: str('Tekst'), published: bool('Op de site zetten') }, ['title', 'body']),
    annotations: WRITE,
    handler: (a) => op.savePostOp(a),
  },
  {
    name: 'send_newsletter',
    title: 'Nieuwsbrief versturen',
    description: 'Verstuur een bericht als nieuwsbrief naar alle bevestigde abonnees (of test=true: alleen naar het meldingsadres). Kan niet ongedaan gemaakt worden: vraag altijd expliciet bevestiging en zet dan confirm=true.',
    inputSchema: schema({ post_id: str('Id van het bericht'), confirm: bool('Moet true zijn'), test: bool('Alleen een testmail') }, ['post_id', 'confirm']),
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    handler: (a, ctx) =>
      a.confirm === true ? op.sendPostOp({ id: a.post_id, test: a.test === true }, ctx.site) : { error: 'Zet confirm op true na bevestiging door de gebruiker.' },
  },
  {
    name: 'send_waiting_mails',
    title: 'Wachtende mails versturen',
    description: 'Verstuur de mails die in de wachtrij staan (bevestigingen, meldingen, nieuwsbriefbevestigingen die vertrokken toen Resend nog niet werkte). Max 25 per keer; geeft terug hoeveel er nog wachten.',
    inputSchema: schema(),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    handler: () => op.flushMails(),
  },
  {
    name: 'list_shifts',
    title: 'Vrijwilligersshifts',
    description: 'Alle shifts met wie er ingeschreven is.',
    inputSchema: schema({ include_emails: bool('Ook e-mailadressen tonen') }),
    annotations: READ,
    handler: async (a) => ({
      ok: true,
      shifts: (await adminShifts()).map((s) => ({ ...s, signups: a.include_emails ? s.signups : s.signups.map(({ email, phone, ...g }) => g) })),
    }),
  },
  {
    name: 'save_shift',
    title: 'Shift maken of aanpassen',
    description: 'Maak of wijzig een vrijwilligersshift.',
    inputSchema: schema(
      {
        id: str('Id van een bestaande shift (leeg = nieuw)'),
        day: str('Dag, JJJJ-MM-DD'),
        starts: str('Beginuur UU:MM'),
        ends: str('Einduur UU:MM'),
        role: str('Taak, bv. Bar, Soep, Opbouw'),
        capacity: int('Aantal plaatsen', { minimum: 1, maximum: 50 }),
        notes: str('Extra info'),
      },
      ['day', 'starts', 'ends', 'role', 'capacity'],
    ),
    annotations: WRITE,
    handler: (a) => op.saveShiftOp(a),
  },
  {
    name: 'delete_shift',
    title: 'Shift wissen',
    description: 'Wis een shift (en de inschrijvingen erop). Vraag eerst bevestiging.',
    inputSchema: schema({ id: str('Id van de shift') }, ['id']),
    annotations: DESTRUCTIVE,
    handler: (a) => op.deleteShiftOp(a),
  },
];

const result = (id, value) => ({ jsonrpc: '2.0', id, result: value });
const error = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

/** Verwerkt één JSON-RPC-bericht. Null voor notificaties (daar komt geen antwoord op). */
export async function handleMessage(message, ctx) {
  if (!message || typeof message !== 'object' || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return message && typeof message === 'object' && 'id' in message ? error(message.id ?? null, -32600, 'Invalid Request') : null;
  }
  if (!('id' in message)) return null; // notifications/initialized, notifications/cancelled, ...

  const { id, method, params = {} } = message;
  switch (method) {
    case 'initialize': {
      const protocolVersion = PROTOCOL_VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : PROTOCOL_VERSIONS[0];
      return result(id, { protocolVersion, capabilities: { tools: { listChanged: false } }, serverInfo: SERVER_INFO, instructions: INSTRUCTIONS });
    }
    case 'ping':
      return result(id, {});
    case 'tools/list':
      return result(id, { tools: TOOLS.map(({ handler, ...tool }) => tool) });
    case 'tools/call': {
      const tool = TOOLS.find((t) => t.name === params.name);
      if (!tool) return error(id, -32602, `Onbekende tool: ${params.name}`);
      const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
      try {
        const out = await tool.handler(args, ctx);
        const payload = out && typeof out === 'object' ? out : { ok: true, value: out };
        return result(id, { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }], structuredContent: payload, isError: Boolean(payload.error) });
      } catch (err) {
        console.error('[mcp]', params.name, err);
        return result(id, { content: [{ type: 'text', text: `Er ging iets mis: ${err.message}` }], isError: true });
      }
    }
    default:
      return error(id, -32601, `Onbekende methode: ${method}`);
  }
}
