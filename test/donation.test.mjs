import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDonation } from '../api/_lib/donation.js';

const slugs = ['warme-pot', 'soepverdeling'];

test('geldige gift wordt opgeschoond', () => {
  assert.deepEqual(
    parseDonation({ amountCents: 2500, project: 'warme-pot', name: '  Sofie\n', message: 'Warme groeten!' }, slugs),
    { amountCents: 2500, projectSlug: 'warme-pot', name: 'Sofie', message: 'Warme groeten!' },
  );
});

test('bedrag buiten de grenzen of geen geheel getal wordt geweigerd', () => {
  for (const amountCents of [199, 1_000_001, 12.5, '2500x', null]) {
    assert.ok(parseDonation({ amountCents, project: 'warme-pot' }, slugs).error, String(amountCents));
  }
});

test('onbekende actie of lege body wordt geweigerd', () => {
  assert.ok(parseDonation({ amountCents: 500, project: 'bestaat-niet' }, slugs).error);
  assert.ok(parseDonation(null, slugs).error);
});

test('naam en boodschap worden ingekort', () => {
  const gift = parseDonation({ amountCents: 500, project: 'warme-pot', name: 'x'.repeat(100), message: 'y'.repeat(300) }, slugs);
  assert.equal(gift.name.length, 60);
  assert.equal(gift.message.length, 140);
});
