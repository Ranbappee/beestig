import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProgramItem } from '../api/_lib/content.js';
import { KERSTBOOMPKES_KASSA, PROGRAMMA_15_12, UPDATES } from '../api/_lib/updates.js';

test('elk onderdeel van het nieuwe programma volgt dezelfde regels als /admin', () => {
  const ids = new Set();
  for (const item of PROGRAMMA_15_12.items) {
    const { item: parsed, error } = parseProgramItem(item);
    assert.equal(error, undefined, `${item.id}: ${error}`);
    assert.equal(parsed.title, item.title, `${item.id}: titel te lang`);
    assert.equal(parsed.description, item.description || '', `${item.id}: uitleg te lang`);
    assert.ok(!ids.has(item.id), `dubbel id ${item.id}`);
    ids.add(item.id);
    assert.ok(PROGRAMMA_15_12.days.some((d) => d.day === item.day));
  }
});

test('alle bestaande onderdelen blijven bestaan (niets verdwijnt of komt via de startinhoud terug)', () => {
  const seed = ['vr-afterwork', 'vr-verzoek', 'za-brunch', 'za-openair', 'zo-bazaar', 'zo-disco', 'zo-bands', 'ma-markt', 'ma-soep', 'ma-bingo', 'di-markt', 'di-quiz'];
  const ids = PROGRAMMA_15_12.items.map((i) => i.id);
  for (const id of seed) assert.ok(ids.includes(id), id);
});

test('het programma volgt de planning van 15/12', () => {
  const byId = Object.fromEntries(PROGRAMMA_15_12.items.map((i) => [i.id, i]));
  assert.equal(byId['vr-blackfrank'].starts, '22:30');
  assert.match(byId['za-openair'].title, /Charlatan/);
  assert.match(byId['zo-bands'].description, /Marthe De Leeneer.*Indalo.*Mazeys/);
  assert.doesNotMatch(byId['zo-bands'].description, /Rewilding/);
  assert.match(byId['di-quiz'].description, /Aanmelden vanaf 18 u/);
  assert.equal(byId['di-quiz'].starts, '19:00');
  assert.ok(!PROGRAMMA_15_12.items.some((i) => i.day === '2026-12-17'));
  assert.ok(!JSON.stringify(PROGRAMMA_15_12).includes('Bolis Pupul'));
});

test('elke update draait maar één keer en de kerstboomopbrengst wordt één keer geboekt', () => {
  assert.match(UPDATES[0], /create table if not exists updates/);
  for (const block of UPDATES.slice(1)) {
    assert.match(block, /if not exists \(select 1 from updates where id = '[^']+'\)/);
    assert.match(block, /insert into updates \(id\) values \('[^']+'\) on conflict \(id\) do nothing;/);
  }
  assert.equal(KERSTBOOMPKES_KASSA.amountCents, 946805);
  assert.match(UPDATES[2], /'kassa_kerstboompkes_sioen'.*on conflict \(id\) do nothing/);
  assert.match(UPDATES[1], /'''t Kanon met Thang'/);
});
