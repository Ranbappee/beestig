import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMS, describe, parseRegistration, publicForms } from '../api/_lib/forms.js';
import { slugify } from '../api/_lib/util.js';

const before = new Date('2026-12-02T12:00:00+01:00');

test('brunch: geldige inschrijving wordt opgeschoond', () => {
  const result = parseRegistration(
    { kind: 'brunch', name: '  An Peeters ', email: 'An@Example.BE', people: '3', street: 'Reep', number: ' 12 ', notes: 'Veggie\nen glutenvrij' },
    before,
  );
  assert.deepEqual(result, {
    kind: 'brunch',
    data: { name: 'An Peeters', email: 'an@example.be', street: 'Reep', number: '12', people: 3, notes: 'Veggie\nen glutenvrij', newsletter: false },
  });
});

test('eigen actie: links in naam of uitleg worden geweigerd, doel is optioneel', () => {
  const base = { kind: 'actie', title: 'Taarten van Veerle', name: 'Veerle', email: 'v@b.be', description: 'Ik bak taarten.', rules: true };
  assert.match(parseRegistration({ ...base, rules: false }, before).error, /akkoord/);
  assert.equal(parseRegistration(base, before).data.goal, undefined);
  assert.equal(parseRegistration({ ...base, goal: '500' }, before).data.goal, 500);
  assert.match(parseRegistration({ ...base, description: 'Bestel op www.taart.be' }, before).error, /Links/);
});

test('verplichte velden, foute mail en aantallen worden geweigerd', () => {
  const adres = { street: 'Gildestraat', number: '3' };
  assert.match(parseRegistration({ kind: 'brunch', email: 'a@b.be', people: 2, ...adres }, before).error, /naam/i);
  assert.match(parseRegistration({ kind: 'brunch', name: 'A', email: 'geen-mail', people: 2, ...adres }, before).error, /e-mail/i);
  assert.match(parseRegistration({ kind: 'brunch', name: 'A', email: 'a@b.be', people: 0, ...adres }, before).error, /tussen/);
  assert.match(parseRegistration({ kind: 'brunch', name: 'A', email: 'a@b.be', people: 2.5, ...adres }, before).error, /tussen/);
  assert.ok(parseRegistration({ kind: 'bestaat-niet' }, before).error);
  assert.ok(parseRegistration(null, before).error);
});

test('na de deadline is de brunch dicht, de rest niet', () => {
  const late = new Date('2026-12-17T08:00:00+01:00');
  assert.match(parseRegistration({ kind: 'brunch', name: 'A', email: 'a@b.be', people: 2, street: 'Reep', number: '1' }, late).error, /afgesloten/);
  assert.equal(publicForms(late).brunch.closed, true);
  assert.equal(publicForms(late).quiz.closed, false);
  assert.ok(parseRegistration({ kind: 'contact', name: 'A', email: 'a@b.be', topic: 'Pers', message: 'Hallo' }, late).data);
});

test('keuzes en meerkeuze accepteren alleen bestaande opties', () => {
  const base = { kind: 'vrijwilliger', name: 'A', email: 'a@b.be' };
  assert.match(parseRegistration({ ...base, days: [] }, before).error, /minstens/);
  const ok = parseRegistration({ ...base, days: ['Vr 18 december', 'hack', 'Vr 18 december'], tasks: 'Bar' }, before);
  assert.deepEqual(ok.data.days, ['Vr 18 december']);
  assert.deepEqual(ok.data.tasks, ['Bar']);
  assert.ok(parseRegistration({ kind: 'sponsor', company: 'X', name: 'A', email: 'a@b.be', pack: 'Platina' }, before).error);
});

test('checkbox wordt een boolean en verschijnt leesbaar in de samenvatting', () => {
  const { data } = parseRegistration({ kind: 'quiz', team: 'De Beesten', name: 'A', email: 'a@b.be', people: 4, neighbour: 'on' }, before);
  assert.equal(data.neighbour, true);
  assert.match(describe('quiz', data), /Ik woon in de buurt.*: ja/);
  assert.match(describe('quiz', data), /Naam van je ploeg: De Beesten/);
});

test('elk formulier heeft een titel, intro en bevestiging', () => {
  for (const [kind, form] of Object.entries(FORMS)) {
    assert.ok(form.title && form.intro && form.confirmation, kind);
    assert.ok(form.fields.email?.required, `${kind} vraagt een e-mailadres`);
  }
});

test('slugify maakt nette links', () => {
  assert.equal(slugify('Taarten van Veerle!'), 'taarten-van-veerle');
  assert.equal(slugify('  Café Après-Ski  '), 'cafe-apres-ski');
  assert.equal(slugify('!!!'), '');
});

test('plein: goedgekeurde activiteit wordt publiek zonder persoonsgegevens, enkel met toestemming', async () => {
  const { toPublicPlein } = await import('../api/_lib/forms.js');
  const parsed = parseRegistration(
    { kind: 'plein', name: 'Els', email: 'els@koor.be', phone: '0470 00 00 00', group: 'Koor De Nachtegaal', what: 'Kerstliedjes zingen', description: 'We zingen een half uur kerstliedjes.', days: ['Za 19 december', 'Vr 18 december'], people: '12', publicOk: true, rules: true },
    before,
  );
  assert.equal(parsed.data.publicOk, true);
  const shown = toPublicPlein({ status: 'bevestigd', data: parsed.data });
  assert.deepEqual(shown, { what: 'Kerstliedjes zingen', group: 'Koor De Nachtegaal', days: ['Vr 18 december', 'Za 19 december'], description: 'We zingen een half uur kerstliedjes.' });
  assert.ok(!JSON.stringify(shown).includes('els@koor.be') && !JSON.stringify(shown).includes('Els"') && !JSON.stringify(shown).includes('0470'));
  assert.equal(toPublicPlein({ status: 'nieuw', data: parsed.data }), null, 'nog niet goedgekeurd');
  assert.equal(toPublicPlein({ status: 'bevestigd', data: { ...parsed.data, publicOk: false } }), null, 'geen toestemming');
});
