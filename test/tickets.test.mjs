import assert from 'node:assert/strict';
import test from 'node:test';
import { FORMS } from '../api/_lib/forms.js';
import { registrationConfirmation, registrationNotice, ticketPaid, toHtml } from '../api/_lib/mail.js';
import { BINGO_ALL_IN_CENTS, payLink, payLinkFor, QUIZ_CENTS, ticketPrice } from '../api/_lib/tickets.js';

const [allIn, perRonde] = FORMS.bingo.fields.ticket.choice;

test('betaallink: quiz € 20 per ploeg, bingo all-in € 25 per persoon, per ronde niets', () => {
  assert.equal(QUIZ_CENTS, 2000);
  assert.equal(BINGO_ALL_IN_CENTS, 2500);
  assert.equal(ticketPrice('quiz', { people: 4 }).cents, 2000);
  assert.equal(ticketPrice('bingo', { ticket: allIn, people: 3 }).cents, 7500);
  assert.equal(ticketPrice('bingo', { ticket: allIn, people: 3 }).quantity, 3);
  assert.equal(ticketPrice('bingo', { ticket: perRonde, people: 3 }), null);
  assert.equal(ticketPrice('brunch', { people: 2 }), null);
  assert.match(allIn, /€ 25 per persoon/);
});

test('betaallink: wijst naar onze eigen site en vervalt dus niet', () => {
  assert.equal(payLink('https://x', 'abc-123'), 'https://x/api/register?betaal=abc-123');
  const before = process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_SECRET_KEY;
  // Zonder Stripe geen knop: dan beloven we niets wat niet werkt.
  assert.equal(payLinkFor('quiz', {}, 'abc-123', 'https://x'), null);
  if (before) process.env.STRIPE_SECRET_KEY = before;
});

test('bevestigingsmail: betaallink in de tekst én als knop', () => {
  const pay = { url: 'https://x/api/register?betaal=abc', cents: 5000 };
  const mail = registrationConfirmation({ kind: 'bingo', data: { name: 'An', email: 'a@b.be', people: 2, ticket: allIn }, site: 'https://x', pay });
  assert.match(mail.text, /betaal=abc/);
  assert.match(mail.text, /€\s?50\b/);
  assert.equal(mail.button.url, pay.url);
  const notice = registrationNotice({ kind: 'bingo', data: { name: 'An' }, site: 'https://x', pay });
  assert.match(notice.text, /automatisch meegestuurd/);
  assert.doesNotMatch(notice.text, /Stuur een betaallink/);
  const plain = registrationConfirmation({ kind: 'bingo', data: { name: 'An', people: 2, ticket: perRonde }, site: 'https://x' });
  assert.equal(plain.button, null);
  assert.doesNotMatch(plain.text, /betaal=/);
});

test('betaald-mail: plaats zeker, telt mee op de teller', () => {
  const mail = ticketPaid({ kind: 'quiz', data: { name: 'An', team: 'De Beesten', people: 4 }, amountCents: 2000, site: 'https://x' });
  assert.match(mail.subject, /Betaald/);
  assert.match(mail.text, /plaats is zeker/);
  assert.match(mail.text, /teller/);
});

test('mails in de stijl van de site: rood, witte kaart met zwarte rand, gele knop', () => {
  const html = toHtml('Dag An,\n\nKijk op https://x/programma <b>', { button: { label: 'Betaal nu', url: 'https://x/api/register?betaal=1&a="b"' } });
  assert.match(html, /background:#e03247/);
  assert.match(html, /border:4px solid #1d1d1b/);
  assert.match(html, /box-shadow:6px 6px 0 #1d1d1b/);
  assert.match(html, /background:#edd64a/);
  assert.match(html, />Betaal nu &rarr;</);
  assert.match(html, /&lt;b&gt;/, 'tekst blijft ontsnapt');
  assert.match(html, /betaal=1&amp;a=&quot;b&quot;/, 'knop-URL ontsnapt');
  assert.doesNotMatch(toHtml('Hallo'), /Betaal nu/);
});
