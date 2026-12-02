import { euro } from './donation.js';
import { FORMS, describe } from './forms.js';

/*
 * Mails via Resend (https://resend.com). Zonder RESEND_API_KEY en MAIL_FROM wordt er
 * niets verstuurd en werkt de rest gewoon. Een mislukte mail breekt nooit een gift of
 * inschrijving: we loggen de fout en gaan verder.
 */

const SIGNATURE = 'Warme groeten,\nCafé Copain, BarBroos, CLAW, Café Guido en de Dekenij Beestig';
const FOOTER = 'Een Beestig Warme Winter · Oude Beestenmarkt, Gent · vr 18 t.e.m. di 22 december 2026';
const CAUSES = 'Gent Samen Solidair, Exit vzw, Reno vzw en Hospitality Hotel';

export const mailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);

const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Platte tekst → eenvoudige, warme HTML-mail. Links worden klikbaar. */
export function toHtml(text) {
  const body = text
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
<p style="font-size:12px;color:#6b5f66;border-top:1px solid #f0dccb;padding-top:12px;margin-top:24px">${escapeHtml(FOOTER)}</p>
</div></body></html>`;
}

export async function sendMail({ to, subject, text, replyTo }) {
  if (!mailConfigured() || !to) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: process.env.MAIL_FROM,
        to: [to],
        subject,
        text: `${text}\n\n--\n${FOOTER}`,
        html: toHtml(text),
        reply_to: replyTo || process.env.MAIL_REPLY_TO || undefined,
      }),
    });
    if (!res.ok) console.error('[mail]', res.status, await res.text());
    return res.ok;
  } catch (error) {
    console.error('[mail]', error);
    return false;
  }
}

/* ---------- de mails zelf ---------- */

export function donationThanks({ name, amountCents, projectName, projectSlug, site }) {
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

Deze mail is geen fiscaal attest. Een betaalbewijs krijg je apart van onze betaalpartner Stripe.`,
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

export function registrationNotice({ kind, data, site }) {
  const form = FORMS[kind];
  return {
    subject: `[Beestig] Nieuw: ${form.title} · ${data.name ?? ''}`,
    text: `Er is een nieuwe inschrijving binnengekomen: ${form.title}.

${describe(kind, data)}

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
