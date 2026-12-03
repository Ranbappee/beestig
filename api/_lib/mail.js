import { query } from './db.js';
import { describe, FORMS } from './forms.js';
import { euro, newId } from './util.js';

/*
 * Mails via Resend (https://resend.com). Zonder RESEND_API_KEY en MAIL_FROM wordt er
 * niets verstuurd en werkt de rest gewoon. Een mislukte mail breekt nooit een gift of
 * inschrijving: we loggen de fout en gaan verder.
 */

const SIGNATURE = 'Warme groeten,\nCafé Copain, BarBroos, CLAW, Café Guido en de Dekenij Beestig';
const FOOTER = 'Een Beestig Warme Winter · Oude Beestenmarkt, Gent · vr 18 t.e.m. di 22 december 2026';
const CAUSES = 'Gent Samen Solidair, Exit vzw, Reno vzw en Hospitality Hotel';
const RESEND = 'https://api.resend.com';

export const mailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Platte tekst → eenvoudige, warme HTML-mail. Links worden klikbaar. */
export function toHtml(text, { footerHtml = '' } = {}) {
  const body = String(text)
    .split(/\n{2,}/)
    .map((block) => {
      const html = escapeHtml(block)
        .replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${url}" style="color:#c2410c">${url}</a>`)
        .replace(/\n/g, '<br>');
      return `<p style="margin:0 0 16px">${html}</p>`;
    })
    .join('');
  return `<!doctype html><html lang="nl"><body style="margin:0;background:#fff7ee;font-family:Arial,Helvetica,sans-serif;color:#17131a">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
<div style="height:10px;border-radius:10px;background:linear-gradient(90deg,#6cc6ee,#ff7a1a,#e5337a,#6c2bd9)"></div>
<h1 style="font-family:'Arial Black',Arial,sans-serif;font-size:26px;line-height:1.05;margin:20px 0 18px;text-transform:uppercase">Een Beestig Warme Winter</h1>
<div style="font-size:16px;line-height:1.55">${body}</div>
<p style="font-size:12px;color:#6b5f66;border-top:1px solid #f0dccb;padding-top:12px;margin-top:24px">${escapeHtml(FOOTER)}${footerHtml}</p>
</div></body></html>`;
}

function payload({ to, subject, text, replyTo, headers, footerHtml }) {
  return {
    from: process.env.MAIL_FROM,
    to: [to],
    subject,
    text: `${text}\n\n--\n${FOOTER}`,
    html: toHtml(text, { footerHtml }),
    reply_to: replyTo || process.env.MAIL_REPLY_TO || undefined,
    headers,
  };
}

/** Eén mail naar Resend. Null als het lukte, anders de fout. id = Idempotency-Key (geen dubbele mails). */
async function deliver(message, id) {
  try {
    const res = await fetch(`${RESEND}/emails`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'content-type': 'application/json',
        ...(id ? { 'idempotency-key': id } : {}),
      },
      body: JSON.stringify(payload(message)),
    });
    if (res.ok) return null;
    const error = `${res.status} ${(await res.text()).slice(0, 300)}`;
    console.error('[mail]', error);
    return error;
  } catch (error) {
    console.error('[mail]', error);
    return String(error?.message ?? error).slice(0, 300);
  }
}

/**
 * Verstuurt een mail. Lukt dat niet (Resend nog niet ingesteld of even weg), dan komt ze in de
 * wachtrij en vertrekt ze later via flushOutbox (beheer, Claude of de nachtelijke cron), zodat
 * geen bevestiging verloren gaat. queue: false voor mails die later geen zin meer hebben
 * (inloglinks, testmails). Geeft true als de mail nu meteen vertrokken is.
 */
export async function sendMail(message, { queue = true } = {}) {
  if (!message.to) return false;
  const error = mailConfigured() ? await deliver(message) : 'Resend is nog niet ingesteld';
  if (!error) return true;
  if (queue) {
    // Een mislukte wachtrij mag een gift of inschrijving nooit breken.
    await query('insert into mail_outbox (id, message, last_error) values ($1, $2::jsonb, $3)', [newId(), JSON.stringify(message), error]).catch(
      (e) => console.error('[mail outbox]', e),
    );
  }
  return false;
}

const MAX_ATTEMPTS = 5;

export async function waitingMails() {
  const [row] = await query(`select count(*)::int as n from mail_outbox where sent_at is null and attempts < ${MAX_ATTEMPTS}`);
  return row.n;
}

/**
 * Verstuurt wachtende mails, oudste eerst. Na 5 mislukte pogingen geven we een mail op.
 * ponytail: één voor één met een korte pauze (Resend: 2 per seconde), max 25 per keer; bij
 * een grote achterstand druk je in /admin gewoon opnieuw.
 */
export async function flushOutbox(limit = 25) {
  if (!mailConfigured()) return { sent: 0, waiting: await waitingMails() };
  const rows = await query(
    `select id, message from mail_outbox where sent_at is null and attempts < ${MAX_ATTEMPTS} order by created_at limit $1`,
    [limit],
  );
  let sent = 0;
  for (const [i, row] of rows.entries()) {
    if (i) await new Promise((resolve) => setTimeout(resolve, 550));
    const error = await deliver(row.message, row.id);
    if (error) await query('update mail_outbox set attempts = attempts + 1, last_error = $2 where id = $1', [row.id, error]);
    else {
      sent += 1;
      await query('update mail_outbox set sent_at = now(), last_error = null where id = $1', [row.id]);
    }
  }
  return { sent, waiting: await waitingMails() };
}

/** Veel mails tegelijk (nieuwsbrief): per 100 via de batch-API. Geeft het aantal verstuurde terug. */
export async function sendBatch(messages) {
  if (!mailConfigured()) return 0;
  let sent = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100).map(payload);
    try {
      const res = await fetch(`${RESEND}/emails/batch`, {
        method: 'POST',
        headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify(chunk),
      });
      if (res.ok) sent += chunk.length;
      else console.error('[mail batch]', res.status, await res.text());
    } catch (error) {
      console.error('[mail batch]', error);
    }
  }
  return sent;
}

/* ---------- de mails zelf ---------- */

export function donationThanks({ name, amountCents, projectName, projectSlug, site, receiptUrl = null }) {
  const share = projectSlug === 'warme-pot' ? `${site}/#doneer` : `${site}/actie/${projectSlug}`;
  return {
    subject: 'Bedankt voor je gift, dat is beestig warm!',
    text: `Dag ${name || 'warme gever'},

Bedankt! Je gift van ${euro(amountCents)} voor "${projectName}" is goed aangekomen.

Wat gebeurt er met je geld?
Alles wat we inzamelen gaat naar vier Gentse organisaties die jongeren zonder thuis helpen: ${CAUSES}. Bij de laatste telling in Gent hadden 2.490 mensen geen vaste, veilige plek om te wonen, en ongeveer 1 op de 6 van hen was tussen 16 en 25 jaar. Eind januari 2027 maken we bekend hoeveel naar welke organisatie gaat.

Volg de teller: ${site}/#doneer
Zelf je vrienden warm maken? Deel deze link: ${share}

Kom ook langs! Van vrijdag 18 tot en met dinsdag 22 december staat onze verwarmde kerstserre op de Oude Beestenmarkt in Gent, met elke dag een ander programma: ${site}/#programma

${SIGNATURE}

${receiptUrl ? `Je betaalbewijs (om af te drukken of als PDF te bewaren, bijvoorbeeld voor je boekhouding): ${receiptUrl}\n\n` : ''}Deze mail en het betaalbewijs zijn geen fiscaal attest: een gift aan deze actie geeft geen belastingvermindering.`,
  };
}

export function registrationConfirmation({ kind, data, site }) {
  const form = FORMS[kind];
  return {
    subject: `Ontvangen: ${form.title}`,
    text: `Dag ${data.name || ''},

${form.confirmation}

Dit hebben we genoteerd:
${describe(kind, data)}

Klopt er iets niet, of wil je annuleren? Antwoord gewoon op deze mail.

Het volledige programma vind je op ${site}/#programma

${SIGNATURE}`,
  };
}

/** Kerstbrunch: de organisatie keurde de inschrijving goed (de buur woont in de buurt). */
export function registrationApproved({ kind, data, site }) {
  const form = FORMS[kind];
  return {
    subject: `Goedgekeurd: ${form.title}`,
    text: `Dag ${data.name || ''},

Goed nieuws: je inschrijving voor de ${form.title.toLowerCase()} is goedgekeurd. Je bent welkom!

Zaterdag 19 december, van 11 tot 14 uur, in de kerstserre op de Oude Beestenmarkt. De brunch is gratis.

Dit hebben we genoteerd:
${describe(kind, data)}

Kan je toch niet komen? Antwoord gewoon op deze mail, dan geven we je plaats aan een andere buur.

Het volledige programma vind je op ${site}/programma

${SIGNATURE}`,
  };
}

export function registrationNotice({ kind, data, site }) {
  const form = FORMS[kind];
  return {
    subject: `[Beestig] Nieuw: ${form.title} · ${data.name ?? ''}`,
    text: `Er is een nieuwe inschrijving binnengekomen: ${form.title}.

${describe(kind, data)}
${form.approval ? '\nNog goed te keuren: kijk na of dit adres in de buurt ligt. Zet de status in /admin op "bevestigd" om goed te keuren (de buur krijgt dan automatisch een mail), of op "afgehandeld" als het niet klopt.\n' : ''}${form.price ? `\nPrijs: ${form.price}. Stuur een betaallink als dat nodig is.\n` : ''}
Alle inschrijvingen: ${site}/admin`,
  };
}

export function actionOnline({ ownerName, projectName, slug, site }) {
  return {
    subject: `Je actie "${projectName}" staat online`,
    text: `Dag ${ownerName || ''},

Goed nieuws: je actie "${projectName}" staat online! Dit is je eigen pagina, met een teller die meetelt:
${site}/actie/${slug}

Deel die link met je vrienden, familie, collega's of in je WhatsApp-groepen. Alles wat via jouw pagina binnenkomt, telt mee voor de € 15.000 voor Gentse jongeren zonder thuis. Je krijgt een mailtje bij elke gift.

Je pagina aanpassen (uitleg, doelbedrag)? Log in met dit e-mailadres op ${site}/account

Haal je ook cash op? Breng het binnen in de kerstserre op de Oude Beestenmarkt (18 t.e.m. 22 december), dan tellen wij het mee voor jouw actie.

${SIGNATURE}`,
  };
}

export function actionDonation({ ownerName, projectName, slug, amountCents, donorName, message, site }) {
  return {
    subject: `Nieuwe gift voor "${projectName}": ${euro(amountCents)}`,
    text: `Dag ${ownerName || ''},

${donorName || 'Iemand'} gaf net ${euro(amountCents)} voor je actie "${projectName}".${message ? `\n\nBoodschap: "${message}"` : ''}

Bekijk je teller: ${site}/actie/${slug}

Bedankt dat je mee warmte deelt!

${SIGNATURE}`,
  };
}

export function loginLink({ link }) {
  return {
    subject: 'Je inloglink voor Een Beestig Warme Winter',
    text: `Hallo!

Klik op deze link om in te loggen. Hij werkt één keer en is 20 minuten geldig:
${link}

Vroeg je dit niet aan? Dan mag je deze mail gewoon negeren.

${SIGNATURE}`,
  };
}

export function subscribeConfirm({ link }) {
  return {
    subject: 'Bevestig je inschrijving op de nieuwsbrief',
    text: `Hallo!

Nog één klik en je krijgt het nieuws van Een Beestig Warme Winter: het programma, de line-up, hoeveel we samen ophalen en waar het geld naartoe gaat.

Bevestig hier: ${link}

Vroeg je dit niet aan? Dan hoef je niets te doen: zonder bevestiging sturen we je niets.

${SIGNATURE}`,
  };
}

export function newsletterMail({ post, site, unsubscribeUrl }) {
  return {
    subject: post.title,
    text: `${post.title}

${post.body}

Meer op ${site}

${SIGNATURE}

Geen nieuws meer van ons? Schrijf je uit: ${unsubscribeUrl}`,
  };
}

export function shiftConfirmation({ name, shift, site }) {
  const day = new Date(`${shift.day}T12:00:00+01:00`).toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Brussels' });
  return {
    subject: `Je shift: ${shift.role} op ${day}`,
    text: `Dag ${name},

Super dat je meehelpt! Je staat ingeschreven voor:

${shift.role}
${day}, van ${shift.starts} tot ${shift.ends}
Kerstserre op de Oude Beestenmarkt, Gent

Meld je bij aankomst aan de bar. Kan je toch niet? Annuleer via ${site}/account of antwoord op deze mail, dan zoeken we iemand anders.

${SIGNATURE}`,
  };
}
