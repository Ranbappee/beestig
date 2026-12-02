import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDonation } from '../api/_lib/gifts.js';
import { containsLink, eurosToCents, sameSecret } from '../api/_lib/util.js';

const slugs = ['warme-pot', 'soepverdeling'];

test('geldige gift wordt opgeschoond, opties standaard uit', () => {
  assert.deepEqual(parseDonation({ amountCents: 2500, project: 'warme-pot', name: '  Sofie\n', message: 'Warme groeten!' }, slugs), {
    amountCents: 2500,
    projectSlug: 'warme-pot',
    name: 'Sofie',
    message: 'Warme groeten!',
    hideAmount: false,
    newsletter: false,
  });
});

test('opties komen alleen door als ze echt true zijn', () => {
  const gift = parseDonation({ amountCents: 1000, project: 'warme-pot', hideAmount: 'true', newsletter: true }, slugs);
  assert.equal(gift.hideAmount, false);
  assert.equal(gift.newsletter, true);
});

test('bedrag buiten de grenzen of geen geheel getal wordt geweigerd', () => {
  for (const amountCents of [199, 1_000_001, 12.5, '2500x', null]) {
    assert.ok(parseDonation({ amountCents, project: 'warme-pot' }, slugs).error, String(amountCents));
  }
});

test('onbekende actie, lege body of links in de boodschap worden geweigerd', () => {
  assert.ok(parseDonation({ amountCents: 500, project: 'bestaat-niet' }, slugs).error);
  assert.ok(parseDonation(null, slugs).error);
  assert.match(parseDonation({ amountCents: 500, project: 'warme-pot', message: 'kijk op www.spam.ru' }, slugs).error, /Links/);
  assert.match(parseDonation({ amountCents: 500, project: 'warme-pot', name: 'https://x.be' }, slugs).error, /Links/);
});

test('naam en boodschap worden ingekort', () => {
  const gift = parseDonation({ amountCents: 500, project: 'warme-pot', name: 'x'.repeat(100), message: 'y'.repeat(300) }, slugs);
  assert.equal(gift.name.length, 60);
  assert.equal(gift.message.length, 140);
});

test('euro naar centen begrijpt Belgische en Engelse notatie', () => {
  assert.equal(eurosToCents('312,50'), 31250);
  assert.equal(eurosToCents('1.250,50'), 125050);
  assert.equal(eurosToCents('12.5'), 1250);
  assert.equal(eurosToCents('1.250'), 125000);
  assert.equal(eurosToCents('€ 20'), 2000);
  assert.equal(eurosToCents(12.5), 1250);
  assert.ok(Number.isNaN(eurosToCents('twintig')));
});

test('links herkennen zonder gewone zinnen te weigeren', () => {
  assert.equal(containsLink('Warme groeten van de buren!'), false);
  assert.equal(containsLink('Ik ben 3.5 jaar'), false);
  assert.equal(containsLink('bezoek beestig.gent'), true);
  assert.equal(containsLink('HTTP://x'), true);
});

test('geheimen vergelijken in constante tijd, ook bij andere lengte', () => {
  assert.equal(sameSecret('abc', 'abc'), true);
  assert.equal(sameSecret('abc', 'abcd'), false);
});
